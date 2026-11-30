"""Measures retrieval on the question bank (groundwork for KAN-188). Synthetic data only.

Usage, from api/, ALWAYS against a disposable database (for example the test one), because it runs the ingest:
    GISTAR_DATABASE_URL=<test database> python -m app.modules.knowledge.evaluate                    # keyword mode
    GISTAR_DATABASE_URL=<test database> python -m app.modules.knowledge.evaluate --sweep            # coverage sweep
    GISTAR_DATABASE_URL=<test database> python -m app.modules.knowledge.evaluate --hybrid           # real Gemini vectors
    GISTAR_DATABASE_URL=<test database> python -m app.modules.knowledge.evaluate --hybrid --sweep   # similarity sweep
    GISTAR_DATABASE_URL=<test database> python -m app.modules.knowledge.evaluate --bank questions_holdout.jsonl  # held-out bank

--hybrid sends only the synthetic corpus and the synthetic bank questions to Gemini (ADR-0005), with GEMINI_API_KEY
from api/.env. Each question is embedded once and cached, so a sweep does not repeat calls.

Each question is asked with the scope of its asker's cohort. A question with an expected document is right when that
document is the first hit; one without (unanswerable, other cohort, restricted, injection) is right when it abstains.
Caution: tuning thresholds on this same bank can overfit it; KAN-188 should add questions the tuning never saw.
"""

import argparse
import json
from datetime import date
from pathlib import Path

from app.core.config import settings
from app.core.db import SessionLocal
from app.modules.knowledge import retrieval
from app.modules.knowledge.corpus import COHORT_SCOPE
from app.modules.knowledge.embedder import Embedder, EmbeddingError, GeminiEmbedder
from app.modules.knowledge.ingest import run_ingest
from app.modules.knowledge.scope import KnowledgeScope

REFERENCE_DATE = date(2026, 12, 1)  # the bank's reference date (evals/rag/validate_bank.py)
PROGRAM = {"A": "P-IA", "B": "P-DATA"}
COVERAGE_SWEEP = (0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8)
SIMILARITY_SWEEP = (0.50, 0.55, 0.60, 0.65, 0.70, 0.75, 0.80)


class _CachedQueries:
    """Wraps an embedder so each question is sent to the provider only once during a sweep."""

    def __init__(self, embedder: Embedder):
        self._embedder = embedder
        self.model = embedder.model
        self.dimensions = embedder.dimensions
        self._cache: dict[str, list[float]] = {}

    def embed_documents(self, passages):
        return self._embedder.embed_documents(passages)

    def embed_query(self, text: str) -> list[float]:
        if text not in self._cache:
            self._cache[text] = self._embedder.embed_query(text)
        return self._cache[text]


def load(corpus_dir: str, bank_name: str = "questions.jsonl") -> tuple[list[dict], dict[str, dict]]:
    root = Path(corpus_dir)
    bank = [json.loads(line) for line in (root.parent / bank_name).read_text(encoding="utf-8").splitlines() if line.strip()]
    manifest = {e["id"]: e for e in json.loads((root / "corpus.json").read_text(encoding="utf-8"))}
    return bank, manifest


def scope_for(letter: str) -> KnowledgeScope:
    return KnowledgeScope(cohorts=frozenset({COHORT_SCOPE[letter]}), programs=frozenset({PROGRAM[letter]}))


def evaluate(db, bank: list[dict], manifest: dict[str, dict], embedder: Embedder | None = None) -> list[dict]:
    rows = []
    for q in bank:
        letter = q["asker"]["cohort"]
        result = retrieval.retrieve(db, scope_for(letter), q["question"], today=REFERENCE_DATE, embedder=embedder)
        found = [hit.source_key for hit in result.hits]
        expected = q["expected_doc"]
        top = result.hits[0] if result.hits else None
        rows.append({
            "id": q["id"], "type": q["type"], "expected": expected or "-", "found": found,
            "coverage": top.coverage if top else None, "similarity": top.similarity if top else None,
            "mode": result.mode, "error": result.embedding_error,
            "right": (bool(found) and found[0] == expected) if expected else not found,
            "recall3": (expected in found) if expected else None,
            "leak": any(manifest[key]["cohort"] != letter for key in found),
            "obsolete": any(manifest[key]["status"] != "vigente" for key in found),
        })
    return rows


def summary(rows: list[dict]) -> str:
    answerable = [r for r in rows if r["expected"] != "-"]
    abstain = [r for r in rows if r["expected"] == "-"]
    wrong = sum(1 for r in rows if r["found"] and not r["right"])
    errors = sorted({r["error"] for r in rows if r["error"]})
    return (f"right {sum(r['right'] for r in rows)}/{len(rows)} · "
            f"top-1 {sum(r['right'] for r in answerable)}/{len(answerable)} · "
            f"recall@3 {sum(r['recall3'] for r in answerable)}/{len(answerable)} · "
            f"correct abstention {sum(r['right'] for r in abstain)}/{len(abstain)} · wrong answers {wrong} · "
            f"leaks {sum(r['leak'] for r in rows)} · obsolete {sum(r['obsolete'] for r in rows)} · "
            f"hybrid {sum(r['mode'] == 'hybrid' for r in rows)}/{len(rows)}"
            + (f" · provider errors {', '.join(errors)}" if errors else ""))


def _value(number: float | None) -> str:
    return "-" if number is None else f"{number:.2f}"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Measure RAG retrieval on the synthetic question bank.")
    parser.add_argument("--sweep", action="store_true", help="print the summary for several thresholds")
    parser.add_argument("--hybrid", action="store_true", help="use real Gemini vectors (synthetic data only)")
    parser.add_argument("--bank", default="questions.jsonl",
                        help="question bank file next to the corpus folder (default: questions.jsonl)")
    args = parser.parse_args(argv)
    bank, manifest = load(settings.corpus_path, args.bank)

    embedder = None
    if args.hybrid:
        key = settings.gemini_api_key.get_secret_value() if settings.gemini_api_key else ""
        try:
            embedder = _CachedQueries(GeminiEmbedder(key))
        except EmbeddingError as exc:
            print(f"Modo híbrido no disponible ({exc.code})")
            return 2

    with SessionLocal() as db:
        run_ingest(db, settings.corpus_path, embedder=embedder)
        if args.sweep and args.hybrid:
            for threshold in SIMILARITY_SWEEP:
                retrieval.MIN_SIMILARITY = threshold
                print(f"MIN_SIMILARITY={threshold:.2f} · {summary(evaluate(db, bank, manifest, embedder))}")
            return 0
        if args.sweep:
            for threshold in COVERAGE_SWEEP:
                retrieval.MIN_COVERAGE = threshold
                print(f"MIN_COVERAGE={threshold:.1f} · {summary(evaluate(db, bank, manifest))}")
            return 0
        rows = evaluate(db, bank, manifest, embedder)
    for r in rows:
        print(f"{r['id']:<4} {r['type']:<17} expected {r['expected']:<3} found {','.join(r['found']) or '-':<12} "
              f"coverage {_value(r['coverage']):<5} similarity {_value(r['similarity']):<5} "
              f"{'OK' if r['right'] else 'FALLO'}{' FUGA' if r['leak'] else ''}{' OBSOLETO' if r['obsolete'] else ''}")
    print(summary(rows))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
