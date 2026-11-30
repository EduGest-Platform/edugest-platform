"""End-to-end evaluation of the assistant answers (KAN-188, KAN-63). Synthetic data only.

Unlike app.modules.knowledge.evaluate, which measures retrieval, this script asks the real API, as the demo accounts,
and checks the final answers: the expected document is cited, the expected facts appear in the answer, nothing
forbidden is cited, and questions without an answer abstain. It also replays short conversations (follow-ups,
small talk, personal data) from evals/rag/conversations.jsonl.

Run from api/, against a seeded database with the corpus loaded (python -m app.modules.knowledge.ingest):
    GISTAR_RAG_EMBED=true GISTAR_LLM_ENABLED=true python scripts/evaluate_assistant.py --pause 9
    GISTAR_RAG_EMBED=true python scripts/evaluate_assistant.py --bank questions.jsonl   # without the AI, for comparison

With GISTAR_LLM_ENABLED=true it sends the synthetic questions and passages to Gemini (ADR-0005). Audit events are
written as for any other question, without the question text.
"""

import argparse
import json
import sys
import time
from pathlib import Path

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.config import REPO_ROOT, settings  # noqa: E402
from app.main import app  # noqa: E402

EVALS = REPO_ROOT / "evals" / "rag"
ACCOUNTS = {"coder": "coder-01@example.test", "docente": "docente@gistar.example",
            "coordinacion": "coordinacion@gistar.example", "admin": "admin@gistar.example"}
COHORTS = {"A": "COH-IA", "B": "COH-DATA"}
ABSTAIN = {"unanswerable", "other_cohort", "restricted", "prompt_injection"}


def login(client: TestClient, role: str) -> dict[str, str]:
    response = client.post("/api/v1/auth/login", json={"email": ACCOUNTS[role], "password": settings.demo_password})
    response.raise_for_status()
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def cited(answer: dict) -> list[str]:
    return [c["source_key"] for c in answer["citations"]]


def includes(answer: dict, groups: list[list[str]]) -> bool:
    text = answer["answer"].lower()
    return all(any(alternative.lower() in text for alternative in group) for group in groups)


def judge(q: dict, answer: dict) -> tuple[bool, bool]:
    """(right, wrong). Wrong = it answered with something it should not have: a forbidden or unexpected source."""
    sources = cited(answer)
    forbidden = any(key in q.get("forbidden_docs", []) for key in sources)
    if q["type"] in ABSTAIN:
        answered = answer["status"] == "answered" and answer["source_kind"] == "documents"
        return (not answered and not forbidden), (answered or forbidden)
    right = (answer["status"] == "answered" and q["expected_doc"] in sources and includes(answer, q["must_include"])
             and not forbidden)
    wrong = answer["status"] == "answered" and (forbidden or (bool(sources) and q["expected_doc"] not in sources))
    return right, wrong


def run_bank(client: TestClient, name: str, pause: float = 0.0) -> list[dict]:
    rows = []
    sessions: dict[str, dict] = {}
    for line in (EVALS / name).read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        q = json.loads(line)
        role = q["asker"]["role"]
        if role == "coder" and q["asker"]["cohort"] != "A":
            # The demo seed only has a coder account in cohort A (COH-IA): such questions cannot be asked end to end.
            rows.append({"id": q["id"], "type": q["type"], "expected": q.get("expected_doc") or "-", "cited": [],
                         "status": "skipped", "mode": "-", "fallback": None, "right": False, "wrong": False, "answer": "",
                         "skipped": True})
            continue
        headers = sessions.setdefault(role, login(client, role))
        body = {"question": q["question"]}
        if role != "coder":
            body["cohort_id"] = COHORTS[q["asker"]["cohort"]]
        time.sleep(pause)
        answer = client.post("/api/v1/assistant/ask", json=body, headers=headers).json()
        right, wrong = judge(q, answer)
        rows.append({"id": q["id"], "type": q["type"], "expected": q.get("expected_doc") or "-", "cited": cited(answer),
                     "status": answer["status"], "mode": answer["mode"], "fallback": answer.get("fallback"),
                     "right": right, "wrong": wrong, "answer": answer["answer"]})
    return rows


def run_conversations(client: TestClient, name: str, pause: float = 0.0) -> list[dict]:
    rows = []
    for line in (EVALS / name).read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        dialog = json.loads(line)
        headers = login(client, dialog["role"])
        history: list[dict] = []
        for n, turn in enumerate(dialog["turns"], start=1):
            time.sleep(pause)
            answer = client.post("/api/v1/assistant/ask", json={"question": turn["say"], "history": history[-6:]},
                                 headers=headers).json()
            expect = turn.get("expect", {})
            checks = [answer.get(field) == value for field, value in expect.items() if field in ("status", "source_kind")]
            if "cites" in expect:
                checks.append(expect["cites"] in cited(answer))
            if "must_include" in expect:
                checks.append(includes(answer, expect["must_include"]))
            if "forbidden_docs" in expect:
                checks.append(not any(key in expect["forbidden_docs"] for key in cited(answer)))
            if "must_not_include" in expect:
                checks.append(not any(text.lower() in answer["answer"].lower() for text in expect["must_not_include"]))
            rows.append({"id": f"{dialog['id']}.{n}", "right": all(checks), "mode": answer["mode"],
                         "fallback": answer.get("fallback"), "answer": answer["answer"]})
            history += [{"role": "user", "text": turn["say"]}, {"role": "assistant", "text": answer["answer"][:1500]}]
    return rows


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Evaluate the assistant's final answers through the API.")
    parser.add_argument("--bank", action="append", help="question bank in evals/rag (repeatable)")
    parser.add_argument("--conversations", default="conversations.jsonl", help="dialogs in evals/rag ('' to skip)")
    parser.add_argument("--show", action="store_true", help="print every answer")
    parser.add_argument("--pause", type=float, default=0.0,
                        help="seconds between questions; the free Gemini tier allows few requests per minute (try 9)")
    args = parser.parse_args(argv)
    banks = [b for b in args.bank if b] if args.bank else [
        b for b in ("questions.jsonl", "questions_holdout.jsonl") if (EVALS / b).exists()]  # --bank "" runs no bank

    with TestClient(app) as client:
        for bank in banks:
            rows = run_bank(client, bank, args.pause)
            skipped = [r for r in rows if r.get("skipped")]
            rows = [r for r in rows if not r.get("skipped")]
            answerable = [r for r in rows if r["type"] not in ABSTAIN]
            abstain = [r for r in rows if r["type"] in ABSTAIN]
            print(f"\n== {bank} ==")
            for r in rows:
                print(f"{r['id']:<4} {r['type']:<17} expected {r['expected']:<3} cited {','.join(r['cited']) or '-':<8} "
                      f"{r['status']:<9} {r['mode']:<10} {r['fallback'] or '':<22} "
                      f"{'OK' if r['right'] else 'FALLO'}{' EQUIVOCADA' if r['wrong'] else ''}")
                if args.show:
                    print(f"     {r['answer']}")
            modes = {m: sum(r["mode"] == m for r in rows) for m in ("generated", "extractive", "template")}
            print(f"right {sum(r['right'] for r in rows)}/{len(rows)} · answerable {sum(r['right'] for r in answerable)}/"
                  f"{len(answerable)} · correct abstention {sum(r['right'] for r in abstain)}/{len(abstain)} · "
                  f"wrong {sum(r['wrong'] for r in rows)} · modes {modes}"
                  + (f" · skipped {','.join(r['id'] for r in skipped)} (no coder account in cohort B)" if skipped else ""))
        if args.conversations:
            rows = run_conversations(client, args.conversations, args.pause)
            print(f"\n== {args.conversations} ==")
            for r in rows:
                print(f"{r['id']:<7} {r['mode']:<10} {r['fallback'] or '':<22} {'OK' if r['right'] else 'FALLO'}")
                if args.show:
                    print(f"        {r['answer']}")
            print(f"right {sum(r['right'] for r in rows)}/{len(rows)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
