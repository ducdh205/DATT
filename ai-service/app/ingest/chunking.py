"""Four chunking strategies compared in the week-16 experiment. Default: recursive, 512 tokens, overlap 64,
counted with the bge-m3 tokenizer."""

from functools import lru_cache
from typing import Callable, Literal

from langchain_core.embeddings import Embeddings
from langchain_text_splitters import MarkdownHeaderTextSplitter, RecursiveCharacterTextSplitter

from app.ingest.models import Chunk, SourceDoc
from app.ingest.textnorm import canonical_province, normalize_text

Strategy = Literal["fixed", "recursive", "heading", "semantic"]
LengthFn = Callable[[str], int]

TOKENIZER_ID = "BAAI/bge-m3"
RECURSIVE_SEPARATORS = ["\n\n", "\n", ". ", "; ", ", ", " ", ""]


@lru_cache(maxsize=1)
def _tokenizer():
    from transformers import AutoTokenizer  # heavy import, only when real token counts are needed

    return AutoTokenizer.from_pretrained(TOKENIZER_ID)


def bge_m3_token_len(text: str) -> int:
    return len(_tokenizer().encode(text, add_special_tokens=False))


def _recursive(size: int, overlap: int, length_fn: LengthFn) -> RecursiveCharacterTextSplitter:
    return RecursiveCharacterTextSplitter(
        chunk_size=size, chunk_overlap=overlap, length_function=length_fn, separators=RECURSIVE_SEPARATORS, keep_separator=True
    )


def _cap(pieces: list[str], size: int, overlap: int, length_fn: LengthFn) -> list[str]:
    """Keep pieces that fit in `size`; split the longer ones with the recursive splitter."""
    splitter = _recursive(size, overlap, length_fn)
    out: list[str] = []
    for piece in pieces:
        if length_fn(piece) <= size:
            out.append(piece)
        else:
            out.extend(splitter.split_text(piece))
    return out


def _split(text: str, strategy: Strategy, size: int, overlap: int, length_fn: LengthFn, embeddings: Embeddings | None) -> list[str]:
    if strategy == "recursive":
        return _recursive(size, overlap, length_fn).split_text(text)
    if strategy == "fixed":
        # ignores document structure: only whitespace boundaries, windows of `size`
        return RecursiveCharacterTextSplitter(
            chunk_size=size, chunk_overlap=overlap, length_function=length_fn, separators=[" ", ""]
        ).split_text(text)
    if strategy == "heading":
        sections = MarkdownHeaderTextSplitter(headers_to_split_on=[("#", "h1"), ("##", "h2")], strip_headers=False).split_text(text)
        bodies = [s.page_content.strip() for s in sections]
        return _cap([b for b in bodies if b], size, overlap, length_fn)
    if strategy == "semantic":
        from langchain_experimental.text_splitter import SemanticChunker

        assert embeddings is not None  # chunk_document checks this before splitting
        pieces = SemanticChunker(embeddings, breakpoint_threshold_type="percentile", breakpoint_threshold_amount=95).split_text(text)
        # semantic groups can exceed the model window; cap them like the other strategies
        return _cap(pieces, size, overlap, length_fn)
    raise ValueError(f"unknown strategy {strategy!r}")


def chunk_document(
    doc: SourceDoc,
    strategy: Strategy = "recursive",
    size: int = 512,
    overlap: int = 64,
    length_fn: LengthFn | None = None,
    embeddings: Embeddings | None = None,
) -> list[Chunk]:
    if strategy == "semantic" and embeddings is None:
        raise ValueError("semantic chunking requires `embeddings`")
    text = normalize_text(doc.content)
    if not text:
        return []
    title = normalize_text(doc.title)
    bodies = [b.strip() for b in _split(text, strategy, size, overlap, length_fn or bge_m3_token_len, embeddings)]
    base = {k: v for k, v in doc.metadata.model_dump().items() if v is not None}
    if "province" in base:
        # live edits skip clean.py: payload filters need the canonical (NFC) province name
        base["province"] = canonical_province(base["province"]) or normalize_text(base["province"])
    return [
        Chunk(
            chunk_id=f"{doc.doc_id}#{i}",
            doc_id=doc.doc_id,
            text=f"{title}\n{body}",
            metadata={**base, "doc_type": doc.doc_type, "title": title, "chunk_index": i},
        )
        for i, body in enumerate(b for b in bodies if b)
    ]
