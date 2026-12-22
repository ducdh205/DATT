"""Sơ đồ của trợ lý. Mỗi tin nhắn đi qua input_guard → router, rồi vào một trong bốn nhánh:

    chitchat       trò chuyện xã giao
    out_of_scope   việc ngoài phạm vi, trả lời câu viết sẵn
    knowledge      rewrite → cache_lookup → retrieve → answer   (cache có sẵn câu trả lời thì bỏ qua hai bước cuối)
    action         agent → confirm_gate → tools → agent → ...   (lặp tới khi agent không gọi công cụ nữa)

Cuối cùng mọi nhánh đều qua output_guard → memory_update. Tin nhắn không hợp lệ thì input_guard → refuse → output_guard.
"""

from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.graph import END, START, StateGraph
from langgraph.graph.state import CompiledStateGraph
from langgraph.store.base import BaseStore

from app.agent.context import GraphDeps
from app.agent.guardrails import InputCheck
from app.agent.nodes.action import ActionNodes
from app.agent.nodes.guards import input_guard, output_guard, refuse
from app.agent.nodes.knowledge import KnowledgeNodes
from app.agent.nodes.talk import TalkNodes, out_of_scope
from app.agent.state import AgentState, as_model

__all__ = ["GraphDeps", "build_graph"]

# ý định → node đầu tiên của nhánh
FIRST_NODE = {"chitchat": "chitchat", "knowledge": "rewrite", "action": "agent", "out_of_scope": "out_of_scope"}


def _after_guard(state: AgentState) -> str:
    guard = as_model(state.get("guard"), InputCheck)
    return "router" if guard is not None and guard.allowed else "refuse"


def _after_router(state: AgentState) -> str:
    return FIRST_NODE.get(state.get("intent"), "agent")


def _after_cache(state: AgentState) -> str:
    return "output_guard" if "cached" in (state.get("flags") or []) else "retrieve"


def _after_agent(state: AgentState) -> str:
    last_message = state["messages"][-1]
    return "confirm_gate" if getattr(last_message, "tool_calls", None) else "output_guard"


def build_graph(deps: GraphDeps, checkpointer: BaseCheckpointSaver, store: BaseStore) -> CompiledStateGraph:
    """`checkpointer` lưu cuộc trò chuyện, `store` lưu sở thích lâu dài của từng người dùng."""
    talk = TalkNodes(deps)
    knowledge = KnowledgeNodes(deps)
    action = ActionNodes(deps)

    graph = StateGraph(AgentState)
    graph.add_node("input_guard", input_guard)
    graph.add_node("refuse", refuse)
    graph.add_node("router", talk.router)
    graph.add_node("chitchat", talk.chitchat)
    graph.add_node("out_of_scope", out_of_scope)
    graph.add_node("rewrite", knowledge.rewrite)
    graph.add_node("cache_lookup", knowledge.cache_lookup)
    graph.add_node("retrieve", knowledge.retrieve)
    graph.add_node("answer", knowledge.answer)
    graph.add_node("agent", action.agent)
    graph.add_node("confirm_gate", action.confirm_gate)
    graph.add_node("tools", action.tools)
    graph.add_node("output_guard", output_guard)
    graph.add_node("memory_update", talk.memory_update)

    graph.add_edge(START, "input_guard")
    graph.add_conditional_edges("input_guard", _after_guard, ["router", "refuse"])
    graph.add_conditional_edges("router", _after_router, list(FIRST_NODE.values()))

    graph.add_edge("rewrite", "cache_lookup")
    graph.add_conditional_edges("cache_lookup", _after_cache, ["retrieve", "output_guard"])
    graph.add_edge("retrieve", "answer")

    graph.add_conditional_edges("agent", _after_agent, ["confirm_gate", "output_guard"])
    graph.add_edge("confirm_gate", "tools")
    graph.add_edge("tools", "agent")

    for node in ("refuse", "chitchat", "out_of_scope", "answer"):
        graph.add_edge(node, "output_guard")
    graph.add_edge("output_guard", "memory_update")
    graph.add_edge("memory_update", END)
    return graph.compile(checkpointer=checkpointer, store=store)
