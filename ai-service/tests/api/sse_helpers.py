"""Parse an SSE response body (as returned by TestClient) into (event, data) pairs."""

import json


def parse_sse(body: str) -> list[tuple[str, dict]]:
    events = []
    for block in body.replace("\r\n", "\n").split("\n\n"):
        event, data = None, []
        for line in block.split("\n"):
            if line.startswith("event:"):
                event = line[6:].strip()
            elif line.startswith("data:"):
                data.append(line[5:].lstrip())
        if event:
            events.append((event, json.loads("\n".join(data)) if data else {}))
    return events


def names(events: list[tuple[str, dict]]) -> list[str]:
    return [e for e, _ in events]
