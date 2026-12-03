from app.agent.backend_client import BackendClient
from app.agent.tools.deps import ToolDeps
from app.agent.tools.registry import WRITE_TOOLS, build_tools
from app.rag.reranker import IdentityReranker
from tests.fakes import FakeRetriever


def _names(role):
    deps = ToolDeps(client=BackendClient("http://backend", "t"), retriever=FakeRetriever(), reranker=IdentityReranker())
    return {t.name for t in build_tools(deps, role)}


def test_guest_gets_guest_tools_not_host_tools():
    names = _names("guest")
    assert "create_booking" in names and "delete_room" not in names


def test_anonymous_gets_only_the_five_read_tools():
    assert _names(None) == {"search_knowledge", "search_rooms", "get_homestay_detail", "get_room_detail", "check_availability"}


def test_host_and_admin_get_host_tools():
    assert "delete_room" in _names("host") and "create_booking" not in _names("host")
    assert _names("admin") == _names("host")


def test_write_tools_are_exactly_the_confirmed_list_and_all_reachable():
    assert WRITE_TOOLS == frozenset(
        {
            "create_booking",
            "update_booking",
            "cancel_booking",
            "create_homestay",
            "update_homestay",
            "create_room",
            "update_room",
            "delete_room",
            "reject_booking",
            "confirm_booking",
            "create_review",
        }
    )
    reachable = _names("guest") | _names("host")
    assert WRITE_TOOLS <= reachable
    assert not (WRITE_TOOLS & _names(None))
