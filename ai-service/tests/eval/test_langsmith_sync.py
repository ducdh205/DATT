from langsmith_sync import contains_secret, rag_examples, tool_examples, tool_scores


def test_rag_examples_keep_question_reference_and_type():
    rows = [{"id": "rq-1", "question": "Q?", "reference": "A.", "reference_doc_ids": ["kb:1"], "type": "single_hop"}]
    ex = rag_examples(rows)
    assert ex == [{"inputs": {"question": "Q?"}, "outputs": {"reference": "A.", "reference_doc_ids": ["kb:1"]}, "metadata": {"id": "rq-1", "type": "single_hop"}}]


def test_tool_examples_keep_the_date_templates_and_group_by_id_prefix():
    cases = [{"id": "g-007", "role": "guest", "user": "guest1@homestay.local", "message": "Phòng {today+3}", "expect": {"tools": ["search_rooms"]}}]
    ex = tool_examples(cases)[0]
    assert ex["inputs"] == {"id": "g-007", "role": "guest", "user": "guest1@homestay.local", "message": "Phòng {today+3}"}
    assert ex["outputs"] == {"expect": {"tools": ["search_rooms"]}}
    assert ex["metadata"] == {"id": "g-007", "group": "g", "role": "guest"}


def test_tool_scores_reuse_score_case_and_intent_check():
    ref = {"expect": {"tools": ["search_rooms"], "intent": "action"}}
    good = {"calls": [{"name": "search_rooms", "args": {}}], "intent": "action"}
    assert tool_scores(good, ref) == {"tool_ok": 1, "args_ok": 1}
    wrong_intent = {"calls": [{"name": "search_rooms", "args": {}}], "intent": "knowledge"}
    assert tool_scores(wrong_intent, ref) == {"tool_ok": 0, "args_ok": 0}
    errored = {"calls": [], "intent": None, "error": "APIError: tool call validation failed"}
    assert tool_scores(errored, {"expect": {"tools": []}}) == {"tool_ok": 0, "args_ok": 0}


def test_contains_secret_finds_a_jwt_anywhere_in_a_nested_payload():
    assert contains_secret({"a": [{"b": "Bearer eyJhbGciOiJIUzI1NiJ9.x.y"}]}) is True
    assert contains_secret({"a": [{"b": "không có gì"}], "n": 3}) is False


def test_tool_scores_render_date_templates_in_the_reference():
    from datetime import date, timedelta

    ref = {"expect": {"tools": ["search_rooms"], "args": {"search_rooms": {"check_in": "{today+20}"}}}}
    day = (date.today() + timedelta(days=20)).isoformat()
    assert tool_scores({"calls": [{"name": "search_rooms", "args": {"check_in": day}}], "intent": "action"}, ref) == {"tool_ok": 1, "args_ok": 1}
