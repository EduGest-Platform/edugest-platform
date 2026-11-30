"""Fails when the Alembic history has more than one head.

Two branches that each add a migration on the same parent merge cleanly in Git and still leave two heads, so
`alembic upgrade head` stops working. Run this from `api/` before opening a PR that adds a migration:
`python -m scripts.check_alembic_heads`. CI runs it before the migration check.
"""

import sys
from pathlib import Path

from alembic.config import Config
from alembic.script import ScriptDirectory

API_DIR = Path(__file__).resolve().parents[1]


def find_heads(script_location: Path) -> list[str]:
    config = Config()
    config.set_main_option("script_location", str(script_location))
    return sorted(ScriptDirectory.from_config(config).get_heads())


def failure_message(heads: list[str]) -> str:
    listed = "\n".join(f"  - {head}" for head in heads)
    return (
        f"Alembic has {len(heads)} heads instead of one:\n{listed}\n"
        "Another migration was merged from the same parent. Merge `dev` into your branch and either make your "
        "migration depend on the current head or add a merge revision (`alembic merge -m \"merge heads\" <heads>`)."
    )


def main() -> int:
    heads = find_heads(API_DIR / "alembic")
    if len(heads) == 1:
        print(f"Alembic has a single head: {heads[0]}")
        return 0
    print(failure_message(heads), file=sys.stderr)
    return 1


if __name__ == "__main__":
    sys.exit(main())
