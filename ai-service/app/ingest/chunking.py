"""Cắt tài liệu thành các đoạn nhỏ (chunk) để tìm kiếm.

Hệ thống dùng cách "recursive", mỗi đoạn tối đa 512 token, hai đoạn liền nhau chung 64 token.
Ba cách còn lại chỉ dùng trong eval/ để so sánh.
"""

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
    from transformers import AutoTokenizer  # import chậm nên chỉ import khi cần

    return AutoTokenizer.from_pretrained(TOKENIZER_ID)


def bge_m3_token_len(text: str) -> int:
    return len(_tokenizer().encode(text, add_special_tokens=False))


def _recursive(size: int, overlap: int, length_fn: LengthFn, separators: list[str] = RECURSIVE_SEPARATORS) -> RecursiveCharacterTextSplitter:
    return RecursiveCharacterTextSplitter(chunk_size=size, chunk_overlap=overlap, length_function=length_fn, separators=separators)


def _split_long_pieces(pieces: list[str], splitter: RecursiveCharacterTextSplitter, size: int, length_fn: LengthFn) -> list[str]:
    """Đoạn vừa kích thước thì giữ nguyên, đoạn quá dài thì cắt tiếp."""
    result: list[str] = []
    for piece in pieces:
        if length_fn(piece) <= size:
            result.append(piece)
        else:
            result.extend(splitter.split_text(piece))
    return result


def _split(text: str, strategy: Strategy, size: int, overlap: int, length_fn: LengthFn, embeddings: Embeddings | None) -> list[str]:
    recursive = _recursive(size, overlap, length_fn)
    if strategy == "recursive":  # cắt ở chỗ tự nhiên nhất: hết đoạn, hết dòng, hết câu...
        return recursive.split_text(text)
    if strategy == "fixed":  # cắt đều theo độ dài, không quan tâm cấu trúc văn bản
        return _recursive(size, overlap, length_fn, separators=[" ", ""]).split_text(text)
    if strategy == "heading":  # cắt theo tiêu đề # và ##
        splitter = MarkdownHeaderTextSplitter(headers_to_split_on=[("#", "h1"), ("##", "h2")], strip_headers=False)
        sections = [section.page_content.strip() for section in splitter.split_text(text)]
        return _split_long_pieces([section for section in sections if section], recursive, size, length_fn)
    if strategy == "semantic":  # cắt ở chỗ ý nghĩa thay đổi nhiều
        from langchain_experimental.text_splitter import SemanticChunker

        assert embeddings is not None  # chunk_document đã kiểm tra
        chunker = SemanticChunker(embeddings, breakpoint_threshold_type="percentile", breakpoint_threshold_amount=95)
        return _split_long_pieces(chunker.split_text(text), recursive, size, length_fn)
    raise ValueError(f"unknown strategy {strategy!r}")


def chunk_document(
    doc: SourceDoc,
    strategy: Strategy = "recursive",
    size: int = 512,
    overlap: int = 64,
    length_fn: LengthFn | None = None,
    embeddings: Embeddings | None = None,
) -> list[Chunk]:
    """Cắt một tài liệu thành các đoạn. Mỗi đoạn có tiêu đề ở đầu, để đọc riêng vẫn biết đang nói về homestay nào."""
    if strategy == "semantic" and embeddings is None:
        raise ValueError("semantic chunking requires `embeddings`")
    text = normalize_text(doc.content)
    if not text:
        return []
    title = normalize_text(doc.title)

    metadata = {key: value for key, value in doc.metadata.model_dump().items() if value is not None}
    if "province" in metadata:
        # Tên tỉnh phải viết thống nhất thì lọc theo tỉnh mới đúng.
        metadata["province"] = canonical_province(metadata["province"]) or normalize_text(metadata["province"])

    pieces = [piece.strip() for piece in _split(text, strategy, size, overlap, length_fn or bge_m3_token_len, embeddings)]
    return [
        Chunk(
            chunk_id=f"{doc.doc_id}#{index}",
            doc_id=doc.doc_id,
            text=f"{title}\n{piece}",
            metadata={**metadata, "doc_type": doc.doc_type, "title": title, "chunk_index": index},
        )
        for index, piece in enumerate(piece for piece in pieces if piece)
    ]
