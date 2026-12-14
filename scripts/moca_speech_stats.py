"""Reproducible speech-error statistics for the MoCA research exports (Phase 9).

Stdlib only. Reads a CSV with columns: reference,hypothesis[,group]
and prints WER/CER aggregates identical in method to the TypeScript
implementation (src/lib/moca/research-analytics.ts).

Self-test with known answers:  python scripts/moca_speech_stats.py --selftest
These synthetic checks validate arithmetic only — they are NOT research findings.
"""
import csv
import io
import sys


def tokenize(text: str) -> list[str]:
    return [t for t in text.replace("\u200c", " ").split() if t]


def edit_ops(ref: list[str], hyp: list[str]):
    m, n = len(ref), len(hyp)
    dp = [[0] * (n + 1) for _ in range(m + 1)]
    for i in range(m + 1):
        dp[i][0] = i
    for j in range(n + 1):
        dp[0][j] = j
    for i in range(1, m + 1):
        for j in range(1, n + 1):
            dp[i][j] = dp[i - 1][j - 1] if ref[i - 1] == hyp[j - 1] else 1 + min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1])
    ins = dele = sub = 0
    i, j = m, n
    while i > 0 or j > 0:
        if i > 0 and j > 0 and ref[i - 1] == hyp[j - 1] and dp[i][j] == dp[i - 1][j - 1]:
            i -= 1; j -= 1
        elif j > 0 and dp[i][j] == dp[i][j - 1] + 1:
            ins += 1; j -= 1
        elif i > 0 and dp[i][j] == dp[i - 1][j] + 1:
            dele += 1; i -= 1
        elif i > 0 and j > 0:
            sub += 1; i -= 1; j -= 1
        elif j > 0:
            ins += 1; j -= 1
        else:
            dele += 1; i -= 1
    return ins, dele, sub


def wer_of(reference: str, hypothesis: str) -> float:
    ref = tokenize(reference)
    ins, dele, sub = edit_ops(ref, tokenize(hypothesis))
    if not ref:
        return 0.0 if (ins + dele + sub) == 0 else float(ins + dele + sub)
    return (ins + dele + sub) / len(ref)


def selftest() -> int:
    cases = [
        ("سلام دنیا امروز", "سلام دنیا", 1 / 3),
        ("سلام", "سلام دنیا", 1.0),
        ("عدد پنج", "عدد شش", 0.5),
        ("سلام", "سلام", 0.0),
    ]
    ok = True
    for ref, hyp, expected in cases:
        got = wer_of(ref, hyp)
        match = abs(got - expected) < 1e-9
        ok = ok and match
        print(f"{'PASS' if match else 'FAIL'} wer({ref!r}, {hyp!r}) = {got} (expected {expected})")
    return 0 if ok else 1


def main() -> int:
    if "--selftest" in sys.argv:
        return selftest()
    if len(sys.argv) < 2:
        print("usage: moca_speech_stats.py <csv-with-reference,hypothesis[,group]> | --selftest")
        return 2
    rows = list(csv.DictReader(io.StringIO(open(sys.argv[1], encoding="utf-8-sig").read())))
    groups: dict[str, list[tuple[str, str]]] = {}
    for row in rows:
        groups.setdefault(row.get("group") or "all", []).append((row["reference"], row["hypothesis"]))
    for group, pairs in sorted(groups.items()):
        total_words = 0
        errors = 0
        exact = 0
        for ref, hyp in pairs:
            ins, dele, sub = edit_ops(tokenize(ref), tokenize(hyp))
            total_words += len(tokenize(ref))
            errors += ins + dele + sub
            exact += 1 if tokenize(ref) == tokenize(hyp) else 0
        wer = errors / total_words if total_words else 0.0
        print(f"group={group} n={len(pairs)} wer={wer:.4f} exact_match={exact / len(pairs) if pairs else 0:.4f}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
