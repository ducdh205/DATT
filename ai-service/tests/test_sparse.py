import unicodedata

import mmh3

from app.ingest.sparse import encode_sparse_doc, encode_sparse_query, tokenize_vi


def _h(token: str) -> int:
    return mmh3.hash(token, signed=False)


def test_tokenize_lowercases_and_adds_bigrams():
    tokens = tokenize_vi("Phòng có Hồ Bơi")
    assert "phòng" in tokens
    assert "hồ_bơi" in tokens


def test_tokenize_example_from_spec():
    assert tokenize_vi("hồ bơi") == ["hồ", "bơi", "hồ_bơi"]


def test_nfd_and_nfc_give_the_same_tokens():
    text = "Homestay Đà Lạt có hồ bơi"
    assert tokenize_vi(unicodedata.normalize("NFD", text)) == tokenize_vi(unicodedata.normalize("NFC", text))


def test_sparse_doc_values_are_term_frequencies():
    vec = encode_sparse_doc("a a b")
    got = dict(zip(vec.indices, vec.values))
    assert got == {_h("a"): 2.0, _h("b"): 1.0, _h("a_a"): 1.0, _h("a_b"): 1.0}


def test_sparse_query_values_are_all_one_and_unique():
    vec = encode_sparse_query("hồ bơi hồ bơi")
    assert vec.values and all(v == 1.0 for v in vec.values)
    assert len(set(vec.indices)) == len(vec.indices)


def test_empty_text_gives_empty_vector():
    assert encode_sparse_doc("").indices == []
