"""Trace metadata: every chat run carries prompt_version and user_role (never the token); the router tags intent."""

from unittest.mock import MagicMock

from langchain_core.runnables import RunnableLambda
from langchain_core.tracers.langchain import LangChainTracer

from app.agent.context import chat_config, tag_current_run
from app.prompts import PROMPT_VERSION


class _Collect(LangChainTracer):
    """The production tracer with a mock client: records finished runs instead of uploading them."""

    def __init__(self):
        super().__init__(client=MagicMock(), project_name="test")
        self.runs = []

    def _on_chain_start(self, run):
        pass

    def _on_chain_end(self, run):
        self.runs.append(run)


def test_chat_config_carries_prompt_version_and_role_but_not_the_token():
    cfg = chat_config("t-1", token="eyJhbGciOi.secret", role="guest", user_id=7)
    assert cfg["metadata"] == {"prompt_version": PROMPT_VERSION, "user_role": "guest"}
    assert "eyJ" not in repr(cfg["metadata"])


def test_anonymous_role_is_explicit():
    assert chat_config("t-2")["metadata"]["user_role"] == "anonymous"


def test_tag_current_run_adds_metadata_to_the_traced_run():
    tracer = _Collect()

    def node(x):
        tag_current_run(intent="knowledge")
        return x

    RunnableLambda(node).invoke(1, {"callbacks": [tracer]})
    assert tracer.runs[0].metadata.get("intent") == "knowledge"


def test_tag_current_run_is_a_noop_without_tracing():
    tag_current_run(intent="chitchat")  # must not raise
