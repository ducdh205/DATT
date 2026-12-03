import pytest

pytest.importorskip("ragas")  # the eval dependency group

from run_ragas import is_refusal, ragas_subset  # noqa: E402


def rows(n_answerable: int, n_unanswerable: int) -> list[dict]:
    out = [{"id": f"rq-{i:03d}", "type": "single_hop"} for i in range(1, n_answerable + 1)]
    out += [{"id": f"rq-{i:03d}", "type": "unanswerable"} for i in range(n_answerable + 1, n_answerable + n_unanswerable + 1)]
    return out


def test_subset_is_deterministic_answerable_only_and_sized():
    testset = rows(32, 6)
    a, b = ragas_subset(testset, 20), ragas_subset(testset, 20)
    assert a == b and len(a) == 20
    assert all(int(i[3:]) <= 32 for i in a)


def test_subset_zero_or_too_big_means_all_answerable():
    testset = rows(5, 2)
    assert ragas_subset(testset, 0) == {f"rq-{i:03d}" for i in range(1, 6)}
    assert ragas_subset(testset, 50) == {f"rq-{i:03d}" for i in range(1, 6)}


def test_refusal_markers():
    assert is_refusal("Mình chưa có thông tin về giá vé máy bay.")
    assert not is_refusal("Nhận phòng từ 14:00 [1].")
