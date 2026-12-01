from app.evaluation.metrics import dedupe_docs, mrr, recall_at_k


def test_recall_at_k_cuts_at_k():
    assert recall_at_k(["a", "b", "c"], {"c"}, 2) == 0.0
    assert recall_at_k(["a", "b", "c"], {"c"}, 3) == 1.0


def test_recall_is_fraction_of_gold_found():
    assert recall_at_k(["a", "x"], {"a", "b"}, 5) == 0.5


def test_mrr_uses_first_relevant_rank():
    assert mrr(["a", "b", "c"], {"b"}) == 0.5
    assert mrr(["a"], {"z"}) == 0.0


def test_dedupe_keeps_first_occurrence_order():
    assert dedupe_docs(["a", "a", "b"]) == ["a", "b"]
    assert dedupe_docs(["b", "a", "b", "c"]) == ["b", "a", "c"]
