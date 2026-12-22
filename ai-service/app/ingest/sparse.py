"""Vector từ khóa (kiểu BM25) cho tiếng Việt: đếm số lần mỗi từ xuất hiện.

Ví dụ "hồ bơi" cho ra các từ "hồ", "bơi" và cặp "hồ_bơi". Mỗi từ được đổi thành một con số bằng hàm băm mmh3.
Qdrant tự giảm điểm những từ có trong quá nhiều tài liệu (IDF).
"""

import re
from collections import Counter

import mmh3
from qdrant_client.models import SparseVector

from app.ingest.textnorm import normalize_text

_WORD = re.compile(r"\w+", re.UNICODE)


def tokenize_vi(text: str) -> list[str]:
    syllables = _WORD.findall(normalize_text(text).lower())
    pairs = [f"{first}_{second}" for first, second in zip(syllables, syllables[1:])]
    return syllables + pairs


def _to_vector(counts: Counter) -> SparseVector:
    counts_by_hash: Counter = Counter()
    for token, count in counts.items():
        counts_by_hash[mmh3.hash(token, signed=False)] += count
    return SparseVector(indices=list(counts_by_hash), values=[float(count) for count in counts_by_hash.values()])


def encode_sparse_doc(text: str) -> SparseVector:
    return _to_vector(Counter(tokenize_vi(text)))


def encode_sparse_query(text: str) -> SparseVector:
    return _to_vector(Counter(set(tokenize_vi(text))))  # trong câu hỏi, mỗi từ chỉ tính một lần
