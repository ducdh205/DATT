"""Phần lịch sử gửi cho LLM phải gọn: Groq từ chối (413) yêu cầu dài quá vài nghìn token."""

import json

from langchain_core.messages import AIMessage, HumanMessage, ToolMessage

from app.agent.messages import HISTORY_CHARS, history_for_llm, message_size
from app.agent.tools.common import continue_numbering
from tests.agent.graph_helpers import call

LONG = "Homestay nằm giữa rừng thông. " * 40


def _room(room_id: int) -> dict:
    return {
        "id": room_id,
        "name": f"Phòng {room_id}",
        "pricePerNight": 500000,
        "description": LONG,
        "coverImage": "/uploads/seed/a-very-long-file-name.jpg",
        "weekendPrice": None,
        "updatedAt": "2026-12-22T00:00:00.000Z",
    }


def _turn(number: int, tool_text: str) -> list:
    return [
        HumanMessage(f"câu hỏi {number}"),
        call("search_rooms", {"province": "Đà Lạt"}, f"c{number}"),
        ToolMessage(tool_text, name="search_rooms", tool_call_id=f"c{number}"),
        AIMessage(f"trả lời {number}"),
    ]


def _rooms(count: int = 5) -> str:
    return json.dumps({"total": 16, "rooms": [_room(i) for i in range(count)]}, ensure_ascii=False)


def test_long_chat_stays_within_the_budget_and_keeps_the_newest_turn():
    messages = [message for number in range(6) for message in _turn(number, _rooms())]
    sent = history_for_llm(messages)
    assert sum(map(message_size, sent)) <= HISTORY_CHARS < sum(map(message_size, messages))
    assert [m.content for m in sent if isinstance(m, HumanMessage)][-1] == "câu hỏi 5"
    assert isinstance(sent[0], HumanMessage)


def test_photos_nulls_and_timestamps_are_dropped_but_ids_and_prices_stay():
    sent = history_for_llm(_turn(1, _rooms(1)))
    room = json.loads(sent[2].content)["rooms"][0]
    assert room == {"id": 0, "name": "Phòng 0", "pricePerNight": 500000, "description": LONG}


def test_long_texts_of_older_turns_are_shortened():
    sent = history_for_llm([*_turn(1, _rooms(1)), *_turn(2, "[]")])
    room = json.loads(sent[2].content)["rooms"][0]
    assert room["id"] == 0 and len(room["description"]) < 100


def test_one_huge_turn_shortens_its_earlier_results_but_not_the_latest():
    turn = [HumanMessage("so sánh giúp mình")]
    for number in range(4):
        turn += [call("get_homestay_detail", {"homestay_id": number}, f"d{number}"), ToolMessage(_rooms(2), name="get_homestay_detail", tool_call_id=f"d{number}")]
    sent = history_for_llm(turn)
    texts = [json.loads(m.content)["rooms"][0]["description"] for m in sent if isinstance(m, ToolMessage)]
    assert [len(text) == len(LONG) for text in texts] == [False, False, False, True]


def test_every_tool_call_keeps_its_result_and_the_state_is_not_changed():
    messages = [message for number in range(6) for message in _turn(number, _rooms())]
    before = [m.content for m in messages]
    sent = history_for_llm(messages)
    called = [c["id"] for m in sent if isinstance(m, AIMessage) for c in m.tool_calls]
    answered = [m.tool_call_id for m in sent if isinstance(m, ToolMessage)]
    assert called == answered
    assert [m.content for m in messages] == before


def test_error_text_is_sent_as_is():
    assert history_for_llm(_turn(1, "LỖI NOT_FOUND: không thấy"))[2].content == "LỖI NOT_FOUND: không thấy"


def test_a_tool_call_cut_short_is_not_sent_because_the_llm_would_reject_it():
    stopped = [HumanMessage("tìm phòng"), call("search_rooms", {"province": "Đà Lạt"}, "cut")]
    sent = history_for_llm([*stopped, HumanMessage("tìm lại")])
    assert [message.content for message in sent] == ["tìm phòng", "tìm lại"]


def test_a_second_document_search_in_one_turn_continues_the_numbers():
    def passages(*numbers):
        return json.dumps([{"n": number, "docId": f"d{number}", "title": "T", "text": "x"} for number in numbers])

    first = ToolMessage(passages(1, 2), name="search_knowledge", tool_call_id="k1")
    assert [p["n"] for p in json.loads(continue_numbering(passages(1, 1, 2), [HumanMessage("so sánh"), first]))] == [3, 3, 4]
    assert continue_numbering(passages(1), [HumanMessage("hủy")]) == passages(1)
    assert continue_numbering("LỖI INVALID_ARGS: x", [first]) == "LỖI INVALID_ARGS: x"
