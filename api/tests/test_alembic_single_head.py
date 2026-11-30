"""The migration history must keep a single head, and the check that says so must fail on two."""

from scripts.check_alembic_heads import API_DIR, failure_message, find_heads


def write_revision(versions, revision, down_revision):
    (versions / f"{revision}.py").write_text(f'revision = "{revision}"\ndown_revision = {down_revision!r}\n')


def history(tmp_path, *revisions):
    versions = tmp_path / "versions"
    versions.mkdir()
    for revision, down_revision in revisions:
        write_revision(versions, revision, down_revision)
    return tmp_path


def test_the_repository_history_has_a_single_head():
    assert len(find_heads(API_DIR / "alembic")) == 1


def test_a_linear_history_has_one_head(tmp_path):
    assert find_heads(history(tmp_path, ("a1", None), ("b2", "a1"), ("c3", "b2"))) == ["c3"]


def test_two_migrations_from_the_same_parent_leave_two_heads(tmp_path):
    heads = find_heads(history(tmp_path, ("a1", None), ("b2", "a1"), ("c3", "a1")))
    assert heads == ["b2", "c3"]
    message = failure_message(heads)
    assert "2 heads" in message and "b2" in message and "c3" in message and "alembic merge" in message


def test_a_merge_revision_restores_a_single_head(tmp_path):
    assert find_heads(history(tmp_path, ("a1", None), ("b2", "a1"), ("c3", "a1"), ("d4", ("b2", "c3")))) == ["d4"]
