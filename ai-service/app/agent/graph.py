"""The assistant graph: guard → router → chitchat | knowledge (RAG) | action (ReAct agent) | out_of_scope → guard → memory."""

from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.graph import END, START, StateGraph
from langgraph.graph.state import CompiledStateGraph
from langgraph.store.base import BaseStore

from app.agent.hitl import make_confirm_gate
from app.agent.nodes import GraphDeps, make_nodes
from app.agent.guardrails import InputCheck
from app.agent.state import AgentState, as_model

__all__ = ["GraphDeps", "build_graph"]

_BRANCH = {"chitchat": "chitchat", "knowledge": "rewrite", "action": "agent", "out_of_scope": "out_of_scope"}


def _after_guard(state: AgentState) -> str:
    guard = as_model(state.get("guard"), InputCheck)
    return "router" if guard is not None and guard.allowed else "refuse"


def _after_router(state: AgentState) -> str:
    return _BRANCH.get(state.get("intent") or "action", "agent")


def _after_cache(state: AgentState) -> str:
    return "output_guard" if "cached" in (state.get("flags") or []) else "retrieve"


def _after_agent(state: AgentState) -> str:
    last = state["messages"][-1]
    return "confirm_gate" if getattr(last, "tool_calls", None) else "output_guard"


def build_graph(deps: GraphDeps, checkpointer: BaseCheckpointSaver, store: BaseStore) -> CompiledStateGraph:
    g = StateGraph(AgentState)
    nodes = make_nodes(deps)
    nodes["confirm_gate"] = make_confirm_gate(deps)
    for name, fn in nodes.items():
        g.add_node(name, fn)

    g.add_edge(START, "input_guard")
    g.add_conditional_edges("input_guard", _after_guard, ["router", "refuse"])
    g.add_conditional_edges("router", _after_router, list(set(_BRANCH.values())))
    g.add_edge("rewrite", "cache_lookup")
    g.add_conditional_edges("cache_lookup", _after_cache, ["retrieve", "output_guard"])
    g.add_edge("retrieve", "answer")
    g.add_conditional_edges("agent", _after_agent, ["confirm_gate", "output_guard"])
    g.add_edge("confirm_gate", "tools")
    g.add_edge("tools", "agent")
    for node in ("refuse", "chitchat", "out_of_scope", "answer"):
        g.add_edge(node, "output_guard")
    g.add_edge("output_guard", "memory_update")
    g.add_edge("memory_update", END)
    return g.compile(checkpointer=checkpointer, store=store)
