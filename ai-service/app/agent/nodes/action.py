"""Nhánh hành động: LLM chọn công cụ → người dùng xác nhận → chạy công cụ → quay lại LLM, lặp tới khi xong việc."""

import asyncio

from langchain_core.messages import AIMessage, BaseMessage, SystemMessage, ToolCall, ToolMessage
from langchain_core.runnables import RunnableConfig
from langchain_core.tools import BaseTool
from langgraph.store.base import BaseStore
from langgraph.types import interrupt

from app.agent.backend_client import BackendClient
from app.agent.context import GraphDeps, backend_client, tools_for, user_info
from app.agent.hitl import ConfirmRequest, PendingAction, is_approved
from app.agent.memory import describe_profile, load_profile
from app.agent.messages import clean_tool_calls, history_for_llm, last_human_index, message_text
from app.agent.nodes.booking_check import booking_problem
from app.agent.replies import CANCELLED_REPLY, CANCELLED_TOOL_RESULT, LIMIT_REPLY
from app.agent.state import AgentState
from app.agent.tools.common import continue_numbering
from app.agent.tools.registry import WRITE_TOOLS
from app.agent.tools.summaries import summarize_action
from app.agent.weekdays import calendar_text, today_text, weekend_text
from app.prompts import AGENT_SYSTEM, SYS_CANARY

MAX_TOOL_ROUNDS = 6
ROLE_LABELS = {None: "khách chưa đăng nhập", "guest": "khách (đã đăng nhập)", "host": "chủ nhà", "admin": "quản trị viên"}


def user_declined(messages: list[BaseMessage]) -> bool:
    """Người dùng vừa bấm "Để sau", và ngoài thao tác đó không còn kết quả nào khác cần trả lời."""
    results = []
    for message in reversed(messages):
        if not isinstance(message, ToolMessage):
            break
        results.append(message_text(message))
    return bool(results) and all(result == CANCELLED_TOOL_RESULT for result in results)


async def run_tool(call: ToolCall, available: dict[str, BaseTool], approved: bool) -> str:
    """Chạy một công cụ. Lỗi được trả về dạng chữ để LLM đọc và giải thích cho người dùng, không làm dừng graph."""
    tool = available.get(call["name"])
    if tool is None:
        return f"LỖI UNKNOWN_TOOL: Công cụ {call['name']} không có hoặc người dùng hiện tại không có quyền dùng."
    if call["name"] in WRITE_TOOLS and not approved:
        return CANCELLED_TOOL_RESULT
    try:
        return str(await tool.ainvoke(call["args"]))
    except Exception as error:  # noqa: BLE001 — thường là LLM điền sai tham số
        return f"LỖI INVALID_ARGS: {str(error)[:300]}"


class ActionNodes:
    def __init__(self, deps: GraphDeps):
        self.deps = deps

    async def agent(self, state: AgentState, config: RunnableConfig, *, store: BaseStore) -> dict:
        """Hỏi LLM bước tiếp theo: gọi công cụ nào, hoặc trả lời luôn."""
        if user_declined(state["messages"]):
            return {"messages": [AIMessage(CANCELLED_REPLY)]}  # viết sẵn: không bắt khách chờ LLM chỉ để nghe "ok"

        user = user_info(config)
        rounds = state.get("tool_rounds", 0)
        profile = state.get("profile") or {}
        if rounds == 0 and user.get("user_id") is not None:  # chỉ đọc một lần, ở đầu lượt chat
            profile = (await load_profile(store, user["user_id"])).model_dump()

        system = AGENT_SYSTEM.format(
            canary=SYS_CANARY,
            today=today_text(),
            calendar=calendar_text(),
            weekend=weekend_text(),
            role=ROLE_LABELS.get(user.get("role"), "khách"),
            profile=describe_profile(profile),
        )
        llm = self.deps.main_llm.bind_tools(tools_for(self.deps, config))
        reply = clean_tool_calls(await llm.ainvoke([SystemMessage(system), *history_for_llm(state["messages"])]))

        if getattr(reply, "tool_calls", None) and rounds >= MAX_TOOL_ROUNDS:
            # Không lưu `reply`: tin có lệnh gọi công cụ mà không có kết quả sẽ làm lần gọi LLM sau bị lỗi.
            reply = AIMessage(LIMIT_REPLY)
        return {"messages": [reply], "profile": profile}

    async def confirm_gate(self, state: AgentState, config: RunnableConfig) -> dict:
        """Dừng lại chờ người dùng đồng ý trước khi chạy các công cụ làm thay đổi dữ liệu (đặt, sửa, hủy...).

        interrupt() lưu trạng thái và dừng graph. Khi người dùng bấm nút, langgraph chạy lại node này TỪ ĐẦU và
        interrupt() trả về lựa chọn của họ. Vì vậy phần code phía trên interrupt() chỉ được đọc, không được ghi dữ liệu.
        """
        # Công cụ mà vai trò này không có thì không hỏi, node `tools` sẽ trả lỗi UNKNOWN_TOOL.
        available = {tool.name for tool in tools_for(self.deps, config)}
        calls = [call for call in state["messages"][-1].tool_calls if call["name"] in WRITE_TOOLS and call["name"] in available]
        if not calls:
            return {}

        client = backend_client(self.deps, config)
        problems = await self._find_problems(calls, state, client)
        calls = [call for call in calls if call["id"] not in problems]
        if not calls:
            return {"problems": problems}

        summaries = await asyncio.gather(*(summarize_action(call["name"], call["args"], client) for call in calls))
        actions = [
            PendingAction(tool_call_id=call["id"], tool=call["name"], args=call["args"], summary=summary)
            for call, summary in zip(calls, summaries, strict=True)
        ]
        approved = is_approved(interrupt(ConfirmRequest(actions=actions).model_dump()))
        decisions = {action.tool_call_id: approved for action in actions}
        return {"approvals": {**(state.get("approvals") or {}), **decisions}, "problems": problems}

    async def _find_problems(self, calls: list[ToolCall], state: AgentState, client: BackendClient) -> dict[str, str]:
        """id lệnh gọi → lý do chắc chắn không đặt được phòng. Những lệnh này không hiện thẻ, LLM đọc lý do để làm lại."""
        bookings = [call for call in calls if call["name"] == "create_booking"]
        problems = await asyncio.gather(*(booking_problem(call["args"], state["messages"], client) for call in bookings))
        return {call["id"]: problem for call, problem in zip(bookings, problems, strict=True) if problem}

    async def tools(self, state: AgentState, config: RunnableConfig) -> dict:
        available = {tool.name: tool for tool in tools_for(self.deps, config)}
        approvals = state.get("approvals") or {}
        problems = state.get("problems") or {}
        messages = state["messages"]
        results: list[ToolMessage] = []
        for call in messages[-1].tool_calls:
            content = problems.get(call["id"]) or await run_tool(call, available, approved=approvals.get(call["id"], False))
            if call["name"] == "search_knowledge":
                content = continue_numbering(content, [*messages[last_human_index(messages) :], *results])
            results.append(ToolMessage(content=content, tool_call_id=call["id"], name=call["name"]))
        return {"messages": results, "tool_rounds": state.get("tool_rounds", 0) + 1}
