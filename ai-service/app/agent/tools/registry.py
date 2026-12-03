"""Which tools a user sees depends on their role; write tools are listed for the confirmation gate."""

from typing import Literal

from langchain_core.tools import BaseTool

from app.agent.tools.common import common_tools
from app.agent.tools.deps import ToolDeps
from app.agent.tools.extra import guest_extra_tools, host_extra_tools
from app.agent.tools.guest import guest_tools
from app.agent.tools.host import host_tools

Role = Literal["guest", "host", "admin"]

WRITE_TOOLS: frozenset[str] = frozenset(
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


def build_tools(deps: ToolDeps, role: Role | None) -> list[BaseTool]:
    """Anonymous → read-only common tools; guest → + guest tools; host/admin → + host tools."""
    tools = common_tools(deps)
    if role == "guest":
        tools += guest_tools(deps) + guest_extra_tools(deps)
    elif role in ("host", "admin"):
        tools += host_tools(deps) + host_extra_tools(deps)
    return tools
