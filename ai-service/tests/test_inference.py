"""Local model calls run one at a time on their own worker, so they neither oversubscribe the CPU nor starve the
default executor that router / LLM calls use."""

import asyncio
import contextvars
import threading
import time

from app.inference import run_model


def test_model_calls_never_overlap():
    active, peak, lock = 0, 0, threading.Lock()

    def infer(x):
        nonlocal active, peak
        with lock:
            active += 1
            peak = max(peak, active)
        time.sleep(0.02)
        with lock:
            active -= 1
        return x * 2

    async def main():
        return await asyncio.gather(*(run_model(infer, i) for i in range(8)))

    assert asyncio.run(main()) == [i * 2 for i in range(8)]
    assert peak == 1


def test_a_slow_model_call_does_not_block_the_default_executor():
    release = threading.Event()

    async def main():
        # more queued model calls than the default executor has workers (min(32, cpus + 4))
        slow = asyncio.ensure_future(asyncio.gather(*(run_model(release.wait, 5) for _ in range(40))))
        await asyncio.sleep(0.01)
        t0 = time.perf_counter()
        quick = await asyncio.wait_for(asyncio.gather(*(asyncio.to_thread(lambda: 1) for _ in range(40))), timeout=2)
        elapsed = time.perf_counter() - t0
        release.set()
        await slow
        return quick, elapsed

    quick, elapsed = asyncio.run(main())
    assert sum(quick) == 40 and elapsed < 1


_var = contextvars.ContextVar("v", default=None)


def test_context_variables_follow_the_call():
    async def main():
        _var.set("trace-ctx")
        return await run_model(_var.get)

    assert asyncio.run(main()) == "trace-ctx"


def test_a_cancelled_caller_drops_its_queued_model_call():
    """A chat whose client went away must not leave its rerank queued: it would still burn the model worker."""
    ran, release = [], threading.Event()

    async def main():
        first = asyncio.ensure_future(run_model(release.wait, 5))
        await asyncio.sleep(0.05)  # first call now occupies the worker
        queued = asyncio.ensure_future(run_model(ran.append, "queued"))
        await asyncio.sleep(0.05)
        queued.cancel()
        release.set()
        await first
        await asyncio.sleep(0.1)

    asyncio.run(main())
    assert ran == []
