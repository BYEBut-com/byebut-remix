#!/usr/bin/env python3
"""Scan de claims peligrosas en copy / landings / README / T&C."""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

TERMS = [
    r"e2e",
    r"end-to-end",
    r"end to end",
    r"cifrado de extremo",
    r"cifrado extremo a extremo",
    r"zero[- ]knowledge",
    r"local-?first",
    r"nunca sale del dispositivo",
    r"no vemos tus datos",
    r"production rust",
    r"agent rust (en )?prod",
    r"usado por",
    r"certificado (gdpr|lpdp|iso)",
    r"gdpr compliant",
    r"rendimiento garantizado",
    r"ganancia diaria",
    r"\$BYE",
]

COMPILED = [re.compile(t, re.IGNORECASE) for t in TERMS]

DEFAULT_GLOBS = [
    "**/*landing*.html",
    "**/*landing*.tsx",
    "**/*landing*.jsx",
    "**/*Landing*.tsx",
    "**/README.md",
    "**/*TERMINOS*",
    "**/*terminos*",
    "**/*privacy*",
    "**/*PRIVACY*",
    "**/*copy*.md",
    "**/LANDING*.md",
]


def scan_file(path: Path) -> list[dict]:
    hits: list[dict] = []
    try:
        text = path.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return hits
    for i, line in enumerate(text.splitlines(), 1):
        for rx in COMPILED:
            m = rx.search(line)
            if m:
                hits.append(
                    {
                        "path": str(path),
                        "line": i,
                        "term": m.group(0),
                        "excerpt": line.strip()[:180],
                    }
                )
                break
    return hits


def scan_paths(paths: list[str]) -> list[dict]:
    hits: list[dict] = []
    for raw in paths:
        p = Path(raw)
        if p.is_file():
            hits.extend(scan_file(p))
    return hits


def scan_repo(root: Path) -> list[dict]:
    files: list[Path] = []
    for g in DEFAULT_GLOBS:
        files.extend(root.glob(g))
    # de-dup
    uniq = []
    seen = set()
    for f in files:
        n = str(f).replace("\\", "/")
        if not f.is_file() or n in seen:
            continue
        if "/.kiro/" in n:
            continue
        seen.add(n)
        uniq.append(f)
    hits: list[dict] = []
    for f in uniq:
        hits.extend(scan_file(f))
    return hits


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--paths", nargs="*", default=[])
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()

    if args.paths:
        hits = scan_paths(args.paths)
    else:
        root = Path.cwd()
        hits = scan_repo(root)

    if args.json:
        sys.stdout.write(json.dumps({"hits": hits, "count": len(hits)}, ensure_ascii=False, indent=2) + "\n")
    else:
        if not hits:
            sys.stdout.write("claim-scan: CLEAN\n")
        else:
            sys.stdout.write(f"claim-scan: {len(hits)} hits\n")
            for h in hits[:50]:
                sys.stdout.write(f"- {h['path']}:{h['line']} [{h['term']}] {h['excerpt']}\n")
    # scan never fails the process; bench.py decides
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
