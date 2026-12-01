"""BM25-style sparse vectors for Vietnamese: syllable unigrams + bigrams, hashed with mmh3.

Documents carry term frequencies; queries carry 1.0 per unique token. IDF is applied by Qdrant
(sparse vector `bm25` with modifier IDF), so nothing here needs corpus statistics.
"""

import re
from collections import Counter

import mmh3
from qdrant_client.models import SparseVector

from app.ingest.textnorm import normalize_text

_WORD = re.compile(r"\w+", re.UNICODE)


def tokenize_vi(text: str) -> list[str]:
    syllables = _WORD.findall(normalize_text(text).lower())
    return syllables + [f"{a}_{b}" for a, b in zip(syllables, syllables[1:])]


def _to_vector(counts: Counter) -> SparseVector:
    merged: Counter = Counter()
    for token, n in counts.items():
        merged[mmh3.hash(token, signed=False)] += n  # hash collisions just add up
    return SparseVector(indices=list(merged), values=[float(v) for v in merged.values()])


def encode_sparse_doc(text: str) -> SparseVector:
    return _to_vector(Counter(tokenize_vi(text)))


def encode_sparse_query(text: str) -> SparseVector:
    return _to_vector(Counter(dict.fromkeys(tokenize_vi(text), 1)))
