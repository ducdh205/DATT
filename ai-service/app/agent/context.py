"""Những thứ các node cần dùng chung: model, bộ tìm kiếm (GraphDeps) và thông tin người đang chat (config).

Token và id người dùng chỉ nằm trong config["configurable"], KHÔNG đưa vào state, vì state được lưu xuống Redis.
"""

from dataclasses import dataclass
from typing import Any

from langchain_core.language_models import BaseChatModel
from langchain_core.runnables import RunnableConfig
from langchain_core.tools import BaseTool
from langsmith.run_helpers import get_current_run_tree
from pydantic import SecretStr

from app.agent.backend_client import BackendClient
from app.agent.tools.deps import ToolDeps
from app.agent.tools.registry import build_tools
from app.cache import AnswerCache
from app.prompts import PROMPT_VERSION
from app.rag.reranker import Reranker
from app.rag.retriever import HybridRetriever


@dataclass
class GraphDeps:
    main_llm: BaseChatModel  # viết câu trả lời
    fast_llm: BaseChatModel  # việc nhỏ: phân loại ý định, viết lại câu hỏi, ghi nhớ sở thích
    retriever: HybridRetriever
    reranker: Reranker
    backend_url: str
    cache: AnswerCache | None = None


def chat_config(thread_id: str, token: str | None = None, role: str | None = None, user_id: int | None = None) -> RunnableConfig:
    """Tạo config cho một lượt chat. Luôn dùng hàm này, đừng tự viết dict.

    Token phải bọc trong SecretStr: langgraph chép mọi giá trị str/int của `configurable` xuống Redis và vào log,
    còn SecretStr thì không bị chép và khi in ra chỉ hiện dấu *.
    """
    return {
        "configurable": {
            "thread_id": thread_id,
            "token": SecretStr(token) if token else None,
            "role": role,
            "user_id": user_id,
        },
        # Nhãn hiện trên LangSmith. Không đưa token hay email vào đây.
        "metadata": {"prompt_version": PROMPT_VERSION, "user_role": role or "anonymous"},
    }


def user_info(config: RunnableConfig) -> dict[str, Any]:
    """Phần `configurable` do chat_config tạo: thread_id, token, role, user_id."""
    return (config or {}).get("configurable", {})


def backend_client(deps: GraphDeps, config: RunnableConfig) -> BackendClient:
    """Client gọi backend bằng chính token của người đang chat, nên trợ lý không làm được gì vượt quyền của họ."""
    info = user_info(config)
    token = info.get("token")
    if isinstance(token, SecretStr):
        token = token.get_secret_value()
    return BackendClient(deps.backend_url, token, thread_id=info.get("thread_id"))


def tools_for(deps: GraphDeps, config: RunnableConfig) -> list[BaseTool]:
    """Các công cụ người đang chat được dùng, tùy vai trò."""
    tool_deps = ToolDeps(client=backend_client(deps, config), retriever=deps.retriever, reranker=deps.reranker)
    return build_tools(tool_deps, user_info(config).get("role"))


def tag_current_run(**metadata: Any) -> None:
    """Gắn thêm nhãn cho lượt chạy trên LangSmith. Không bật LangSmith thì hàm này không làm gì."""
    run = get_current_run_tree()
    if run is not None:
        run.add_metadata(metadata)
