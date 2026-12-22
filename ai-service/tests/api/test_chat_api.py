import time

import httpx
import jwt
import pytest
import respx
from fastapi.testclient import TestClient
from langchain_core.messages import AIMessage

from app.agent.router import RouteDecision
from app.api.deps import get_graph, get_http
from app.main import create_app
from tests.agent.graph_helpers import API, call, make
from tests.api.sse_helpers import names, parse_sse

SECRET = "test-jwt-secret"


def bearer(user_id: int, role: str, secret: str = SECRET) -> dict:
    token = jwt.encode({"sub": user_id, "role": role, "exp": int(time.time()) + 600}, secret, algorithm="HS256")
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def client_for():
    def build(main=None, fast=None):
        h = make(main=main, fast=fast)
        app = create_app()
        app.dependency_overrides[get_graph] = lambda: h.graph
        return TestClient(app), h

    return build


def _mock_room():
    respx.get(f"{API}/rooms/12").mock(return_value=httpx.Response(200, json={"data": {"id": 12, "name": "Deluxe"}}))
    return respx.delete(f"{API}/rooms/12").mock(return_value=httpx.Response(200, json={"data": {"id": 12}}))


def test_anonymous_chat_streams_and_ends_with_done(client_for):
    c, _ = client_for(main=[AIMessage("Chào bạn!")], fast=[RouteDecision(intent="chitchat")])
    ev = parse_sse(c.post("/chat", json={"message": "xin chào"}).text)
    assert names(ev)[-1] == "done"
    assert "".join(d["text"] for e, d in ev if e == "token") == "Chào bạn!"
    assert len(ev[-1][1]["threadId"]) >= 8


def test_knowledge_answer_streams_once_with_sources():
    from app.rag.models import RewrittenQuery
    from tests.agent.graph_helpers import chunk

    h = make(main=[AIMessage("Có hồ bơi [1].")], fast=[RouteDecision(intent="knowledge"), RewrittenQuery(query="q")], chunks=[chunk("homestay:1")])
    app = create_app()
    app.dependency_overrides[get_graph] = lambda: h.graph
    ev = parse_sse(TestClient(app).post("/chat", json={"message": "có hồ bơi không?"}).text)
    assert "".join(d["text"] for e, d in ev if e == "token") == "Có hồ bơi [1]."
    assert ("sources", {"items": [{"docId": "homestay:1", "title": "Tài liệu homestay:1", "homestayId": None}]}) in ev


@respx.mock
def test_agent_answer_after_tool_streams_once(client_for):
    respx.get(f"{API}/rooms/search").mock(return_value=httpx.Response(200, json={"data": [{"id": 12}]}))
    c, _ = client_for(main=[call("search_rooms", {"province": "Đà Lạt"}, "s1"), AIMessage("Có phòng #12.")], fast=[RouteDecision(intent="action")])
    ev = parse_sse(c.post("/chat", json={"message": "tìm phòng Đà Lạt"}).text)
    assert names(ev) == ["tool_start", "tool_end", "rooms", "token", "done"]
    assert ev[3][1]["text"] == "Có phòng #12."


def test_message_length_validated(client_for):
    c, _ = client_for()
    assert c.post("/chat", json={"message": ""}).status_code == 422
    assert c.post("/chat", json={"message": "a" * 2001}).status_code == 422


@respx.mock
def test_confirm_then_resume_approved_deletes(client_for):
    delete = _mock_room()
    c, _ = client_for(main=[call("delete_room", {"room_id": 12}, "d1"), AIMessage("Đã xóa phòng.")], fast=[RouteDecision(intent="action")])
    auth = bearer(3, "host")
    ev = parse_sse(c.post("/chat", json={"threadId": "th-del", "message": "xóa phòng 12"}, headers=auth).text)
    confirm = [d for e, d in ev if e == "confirm_required"]
    assert confirm and confirm[0]["actions"][0]["tool"] == "delete_room" and not delete.called

    hist = c.get("/threads/th-del", headers=auth).json()
    assert hist["pendingConfirm"]["actions"][0]["toolCallId"] == "d1"

    ev2 = parse_sse(c.post("/chat/resume", json={"threadId": "th-del", "approved": True}, headers=auth).text)
    assert ("tool_end", {"tool": "delete_room", "ok": True}) in ev2
    assert delete.call_count == 1 and names(ev2)[-1] == "done"


@respx.mock
def test_new_message_while_pending_rejects_the_action(client_for):
    delete = _mock_room()
    c, _ = client_for(
        main=[call("delete_room", {"room_id": 12}, "d1"), AIMessage("Chào bạn!")],
        fast=[RouteDecision(intent="action"), RouteDecision(intent="chitchat")],
    )
    auth = bearer(3, "host")
    c.post("/chat", json={"threadId": "th-p", "message": "xóa phòng 12"}, headers=auth)
    ev = parse_sse(c.post("/chat", json={"threadId": "th-p", "message": "xin chào"}, headers=auth).text)
    assert not delete.called
    assert names(ev) == ["tool_end", "token", "done"]
    assert ev[0][1] == {"tool": "delete_room", "ok": False}
    assert ev[1][1]["text"] == "Chào bạn!"


def test_resume_without_pending_is_an_error(client_for):
    c, _ = client_for()
    ev = parse_sse(c.post("/chat/resume", json={"threadId": "nothing", "approved": True}).text)
    assert names(ev) == ["error", "done"] and ev[0][1]["code"] == "NO_PENDING"


def test_thread_history_is_private_to_its_owner(client_for):
    c, _ = client_for(main=[AIMessage("Chào A!")], fast=[RouteDecision(intent="chitchat")])
    c.post("/chat", json={"threadId": "th-a", "message": "xin chào"}, headers=bearer(7, "guest"))
    mine = c.get("/threads/th-a", headers=bearer(7, "guest")).json()
    assert [m["role"] for m in mine["messages"]] == ["user", "assistant"] and mine["messages"][1]["content"] == "Chào A!"
    assert c.get("/threads/th-a", headers=bearer(8, "guest")).json() == {"messages": [], "pendingConfirm": None}
    assert c.get("/threads/th-a").json()["messages"] == []


@respx.mock
def test_forged_jwt_is_treated_as_anonymous(client_for):
    delete = _mock_room()
    c, _ = client_for(main=[call("delete_room", {"room_id": 12}, "d1"), AIMessage("Bạn cần đăng nhập.")], fast=[RouteDecision(intent="action")])
    ev = parse_sse(c.post("/chat", json={"threadId": "th-f", "message": "xóa phòng 12"}, headers=bearer(3, "host", secret="wrong")).text)
    assert "confirm_required" not in names(ev) and not delete.called
    assert ("tool_end", {"tool": "delete_room", "ok": False}) in ev


class FakeLogs:
    """Backend giữ nhật ký: nhận dòng mới, và trả lại danh sách khi mở lại cuộc trò chuyện."""

    def __init__(self):
        self.rows = []

    async def post(self, path, json):
        self.rows.append({"id": len(self.rows) + 1, "answer": json["answer"], "feedback": None, "threadId": json["threadId"]})
        return httpx.Response(201, json={"data": {"id": len(self.rows)}})

    async def get(self, path, params):
        return httpx.Response(200, json={"data": [row for row in self.rows if row["threadId"] == params["threadId"]]})


@respx.mock
def test_reopened_chat_keeps_room_cards_sources_booking_and_rating(client_for):
    room = {"id": 12, "name": "Gác mái", "pricePerNight": 700000}
    respx.get(f"{API}/rooms/search").mock(return_value=httpx.Response(200, json={"data": [room], "meta": {"total": 1}}))
    respx.get(f"{API}/rooms/12").mock(return_value=httpx.Response(200, json={"data": room}))
    respx.get(f"{API}/rooms/12/availability").mock(return_value=httpx.Response(200, json={"data": {"available": True, "totalPrice": 700000}}))
    respx.post(f"{API}/bookings").mock(return_value=httpx.Response(201, json={"data": {"id": 9, "code": "HS7K2P9Q", "status": "pending"}}))
    stay = {"check_in": "2026-12-26", "check_out": "2026-12-27"}
    c, _ = client_for(
        main=[
            call("search_rooms", {"province": "Đà Lạt", **stay}, "s1"),
            AIMessage("Có 1 phòng."),
            call("create_booking", {"room_id": 12, "num_guests": 2, **stay}, "b1"),
            AIMessage("Đã đặt, mã HS7K2P9Q."),
        ],
        fast=[RouteDecision(intent="action"), RouteDecision(intent="action")],
    )
    logs = FakeLogs()
    c.app.dependency_overrides[get_http] = lambda: logs
    auth = bearer(7, "guest")
    c.post("/chat", json={"threadId": "th-r", "message": "tìm phòng"}, headers=auth)
    logs.rows[0]["feedback"] = 1
    c.post("/chat", json={"threadId": "th-r", "message": "đặt đi"}, headers=auth)
    c.post("/chat/resume", json={"threadId": "th-r", "approved": True}, headers=auth)

    messages = c.get("/threads/th-r", headers=auth).json()["messages"]
    assert [message["role"] for message in messages] == ["user", "assistant", "user", "assistant"]
    assert messages[1]["rooms"] == [room] and messages[1]["stay"]["checkIn"] == "2026-12-26"
    assert (messages[1]["logId"], messages[1]["feedback"]) == (1, 1)
    assert messages[3]["booking"]["code"] == "HS7K2P9Q" and messages[3]["logId"] == 3 and "rooms" not in messages[3]


def test_reopened_knowledge_answer_keeps_its_sources():
    from app.rag.models import RewrittenQuery
    from tests.agent.graph_helpers import chunk

    h = make(main=[AIMessage("Có hồ bơi [1].")], fast=[RouteDecision(intent="knowledge"), RewrittenQuery(query="q")], chunks=[chunk("homestay:1")])
    app = create_app()
    app.dependency_overrides[get_graph] = lambda: h.graph
    c = TestClient(app)
    c.post("/chat", json={"threadId": "th-k", "message": "có hồ bơi không?"})
    reply = c.get("/threads/th-k").json()["messages"][1]
    assert reply["sources"] == [{"docId": "homestay:1", "title": "Tài liệu homestay:1", "homestayId": None}]


def test_chat_started_before_login_moves_to_the_account(client_for):
    c, h = client_for(main=[AIMessage("Chào bạn!"), AIMessage("Chào lại!")], fast=[RouteDecision(intent="chitchat"), RouteDecision(intent="chitchat"), RuntimeError("bỏ qua ghi nhớ")])
    c.post("/chat", json={"threadId": "th-anon", "message": "xin chào"})
    assert c.post("/threads/th-anon/claim").status_code == 401
    assert c.post("/threads/khong-co/claim", headers=bearer(7, "guest")).json() == {"claimed": False}
    assert c.post("/threads/th-anon/claim", headers=bearer(7, "guest")).json() == {"claimed": True}
    mine = c.get("/threads/th-anon", headers=bearer(7, "guest")).json()["messages"]
    assert [message["content"] for message in mine] == ["xin chào", "Chào bạn!"]
    # Nhắn tiếp được, và trợ lý vẫn nhớ câu trước.
    c.post("/chat", json={"threadId": "th-anon", "message": "tiếp nhé"}, headers=bearer(7, "guest"))
    assert "xin chào" in [message.content for message in h.main.calls[1]]
