"""Doc-level retrieval metrics, so different chunkings of the same corpus stay comparable."""


def dedupe_docs(ranked_chunk_doc_ids: list[str]) -> list[str]:
    return list(dict.fromkeys(ranked_chunk_doc_ids))


def recall_at_k(ranked_doc_ids: list[str], gold: set[str], k: int) -> float:
    if not gold:
        return 0.0
    return len(gold & set(ranked_doc_ids[:k])) / len(gold)


def mrr(ranked_doc_ids: list[str], gold: set[str]) -> float:
    for rank, doc_id in enumerate(ranked_doc_ids, start=1):
        if doc_id in gold:
            return 1.0 / rank
    return 0.0
