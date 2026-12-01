import unicodedata

from app.ingest.textnorm import canonical_province, normalize_text


def test_nfd_becomes_nfc():
    nfd = unicodedata.normalize("NFD", "Đà Lạt")
    assert nfd != "Đà Lạt"
    assert normalize_text(nfd) == "Đà Lạt"
    assert unicodedata.is_normalized("NFC", normalize_text(nfd))


def test_strips_html_and_collapses_spaces():
    assert normalize_text("<p>A</p>   B") == "A B"
    assert normalize_text("<div>Xin&nbsp;chào <b>bạn</b></div>") == "Xin chào bạn"


def test_markdown_noise_removed_but_headings_kept():
    text = "# Tiêu đề\n\n**Đậm** và __gạch__\n\n\n\n## Mục 2\nnội   dung"
    assert normalize_text(text) == "# Tiêu đề\n\nĐậm và gạch\n\n## Mục 2\nnội dung"


def test_keeps_paragraph_breaks_and_trims():
    assert normalize_text("  a  \n\n  b \n c  ") == "a\n\nb\nc"


def test_canonical_province_aliases():
    for alias in ["Đà Lạt", "đà lạt", "Da Lat", "TP. Đà Lạt", "Thành phố Đà Lạt", "dalat", unicodedata.normalize("NFD", "Đà Lạt")]:
        assert canonical_province(alias) == "Đà Lạt", alias
    assert canonical_province("Sapa") == "Sa Pa"
    assert canonical_province("Phu Quoc") == "Phú Quốc"
    assert canonical_province("Vung Tau") == "Vũng Tàu"
    assert canonical_province("Hà Nội") is None
    assert canonical_province("") is None
