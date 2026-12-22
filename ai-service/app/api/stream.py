"""Chạy graph và phát ra lần lượt các sự kiện cho khung chat (nội dung sự kiện: xem events.py)."""

import asyncio
import logging
from collections.abc import AsyncIterator, Awaitable, Callable
from typing import Any, TypeVar

from app.api.events import Event, EventMapper, make_event
from app.chatlog import RunStats
from app.metrics import observe_run

log = logging.getLogger(__name__)

T = TypeVar("T")


async def _in_own_task(source: AsyncIterator[T]) -> AsyncIterator[T]:
    """Đọc `source` trong một task riêng, và hủy task đó khi người dùng đóng khung chat.

    Nếu đọc trực tiếp, lúc người dùng rời đi LangGraph không dừng node đang chạy: câu trả lời không ai đọc vẫn
    chiếm CPU và LLM thêm nhiều phút. Hủy cả task thì node dừng ngay.

    Task riêng đọc và bỏ vào hàng đợi, hàm này lấy từ hàng đợi ra.
    """
    queue: asyncio.Queue[tuple[str, Any]] = asyncio.Queue()

    async def read_all() -> None:
        try:
            async for item in source:
                await queue.put(("item", item))
            await queue.put(("end", None))
        except Exception as error:  # noqa: BLE001 — chuyển lỗi sang cho hàm bên ngoài xử lý
            await queue.put(("error", error))

    task = asyncio.create_task(read_all())
    try:
        while True:
            kind, value = await queue.get()
            if kind == "end":
                return
            if kind == "error":
                raise value
            yield value
    finally:
        task.cancel()  # task đã xong thì lệnh này không làm gì


def _error_payload(error: Exception) -> dict:
    # 413: nhà cung cấp LLM từ chối vì yêu cầu quá dài. Gửi lại vẫn dài như vậy nên không mời khách "thử lại".
    if getattr(error, "status_code", None) == 413:
        return {"code": "CHAT_TOO_LONG", "message": "Cuộc trò chuyện đã quá dài, bạn mở cuộc trò chuyện mới rồi hỏi tiếp nhé."}
    return {"code": "INTERNAL", "message": "Trợ lý gặp lỗi, bạn thử lại sau nhé."}


async def stream_run(
    graph: Any,
    graph_input: Any,
    config: dict,
    *,
    thread_id: str | None = None,
    emit_done: bool = True,
    on_finish: Callable[[RunStats, str], Awaitable[int | None]] | None = None,
) -> AsyncIterator[Event]:
    """Luôn kết thúc bằng sự kiện `done`, kể cả khi có lỗi (trừ khi emit_done=False).

    `on_finish(số liệu, câu trả lời)` được gọi trước `done` để lưu nhật ký, và trả về id của dòng nhật ký.
    """
    mapper = EventMapper()
    stats = mapper.stats
    try:
        async for mode, chunk in _in_own_task(graph.astream(graph_input, config, stream_mode=["messages", "updates"])):
            if mode == "messages":
                message, metadata = chunk
                for event in mapper.on_token(message, metadata or {}):
                    yield event
            elif mode == "updates":
                for node, update in (chunk or {}).items():
                    for event in mapper.on_update(node, update):
                        yield event
    except Exception as error:  # noqa: BLE001 — khung chat luôn phải nhận được sự kiện kết thúc
        log.exception("chat run failed")
        stats.error = True
        yield make_event("error", _error_payload(error))
    stats.latency_ms = mapper.elapsed_ms()
    if not emit_done:
        return

    observe_run(stats)
    log_id = None
    if on_finish is not None:
        try:
            log_id = await on_finish(stats, mapper.answer)
        except Exception:  # noqa: BLE001
            log.exception("on_finish failed")
    yield make_event(
        "done",
        {"threadId": thread_id, "logId": log_id, "firstTokenMs": stats.first_token_ms, "latencyMs": stats.latency_ms},
    )
