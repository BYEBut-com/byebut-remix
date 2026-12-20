#!/usr/bin/env python3
"""Discover public GitHub repositories as metadata-only research candidates.

This stage queries a fixed GitHub watchlist and writes provenance plus public
repository metadata to an ignored staging JSONL. It never fetches README files,
source code, or assets, and never writes external material into canonical RAG.

Usage:
    python scripts/github_harvest.py --dry-run
    python scripts/github_harvest.py --domains vertical:esg --per-domain 3
    python scripts/github_harvest.py --per-domain 3 --max-repos 30

The staged candidate is not a learning record. A separate synthesis and
verification step must produce an original, tested pattern before promotion.
"""
import argparse
import hashlib
import json
import os
import sys
import time
import urllib.parse
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "reports" / "autonomy"
CANDIDATE_FILE = ROOT / ".agents" / "data" / "public-research" / "candidates.jsonl"
TOKEN = os.environ.get("GITHUB_TOKEN", "").strip()

# Mismo mapa que battery_regulator::DEFAULT_WATCHLIST pero con queries
# orientadas a REPOS (no a artículos web). keywords = lo que busca un dev.
# Queries probadas contra la API real el 2026-11-14 (GitHub AND-ea todos los
# términos; `in:name,description` + umbral de estrellas propio por query).
WATCHLIST = {
    "vertical:esg": "esg in:name,description stars:>50",
    "vertical:parental-control": "parental control in:name,description stars:>20",
    "vertical:digital-wellness": "screen time wellbeing in:name,description stars:>20",
    "vertical:construction-ai": "construction ai in:name,description stars:>20",
    "vertical:marketing-autonomy": "ai marketing agent in:name,description stars:>50",
    "agents:prediction": "llm agent in:name,description stars:>500",
    "agents:fusion-engines": "procedural generation in:name,description stars:>200",
    "blockchain:l1": "blockchain protocol in:name,description stars:>1000",
    "nuclear:energy": "nuclear reactor simulation in:name,description stars:>20",
    "product:code-clone-army": "code generation llm in:name,description stars:>500",
    # Dominios extra que ya existen en battery y benefician de repos:
    "gamedev": "game ai in:name,description stars:>300",
    "factcheck": "fact-checking in:name,description stars:>20",
}


def gh_get(path, accept="application/vnd.github+json", timeout=30):
    url = path if path.startswith("http") else f"https://api.github.com{path}"
    req = urllib.request.Request(url, headers={"Accept": accept, "User-Agent": "byebut-harvester"})
    if TOKEN:
        req.add_header("Authorization", f"Bearer {TOKEN}")
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def gh_json(path, **kw):
    return json.loads(gh_get(path, **kw))


def repo_digest(item: dict, domain: str, observed_at: str) -> dict:
    """Build a bounded candidate from repository facts, never source prose."""
    if not isinstance(item, dict):
        raise ValueError("GitHub result must be an object")
    full = item.get("full_name")
    url = item.get("html_url")
    if not isinstance(full, str) or not full.strip():
        raise ValueError("GitHub result is missing full_name")
    if not isinstance(url, str):
        raise ValueError(f"{full}: GitHub result is missing html_url")
    parsed_url = urlparse(url)
    if parsed_url.scheme != "https" or parsed_url.hostname != "github.com":
        raise ValueError(f"{full}: unexpected repository URL")

    license_info = item.get("license")
    license_spdx = license_info.get("spdx_id") if isinstance(license_info, dict) else None
    if license_spdx is not None and not isinstance(license_spdx, str):
        license_spdx = None
    candidate_id = hashlib.sha256(f"{domain}\0{full}".encode("utf-8")).hexdigest()[:24]
    topics = item.get("topics")
    topics = [topic[:64] for topic in topics if isinstance(topic, str)][:20] if isinstance(topics, list) else []
    stars = item.get("stargazers_count")
    stars = stars if isinstance(stars, int) and not isinstance(stars, bool) and stars >= 0 else None

    return {
        "candidate_id": candidate_id,
        "source": {
            "kind": "public_repository_metadata",
            "url": url,
            "retrieved_at": observed_at,
            "license_spdx": license_spdx,
            "license_status": "identified" if license_spdx else "unknown",
        },
        "observation": {
            "repository": full,
            "watchlist_domain": domain,
            "stars": stars,
            "primary_language": item.get("language"),
            "topics": topics,
            "pushed_at": item.get("pushed_at"),
            "open_issues": item.get("open_issues_count"),
        },
        "promotion_status": "pending_synthesis",
    }


def append_candidates(candidates: list[dict], path: Path = CANDIDATE_FILE) -> tuple[int, int]:
    """Append unique candidates; the stable id also supports downstream dedup."""
    path.parent.mkdir(parents=True, exist_ok=True)
    known_ids = set()
    if path.exists():
        with path.open("r", encoding="utf-8") as existing:
            for line_number, line in enumerate(existing, 1):
                if not line.strip():
                    continue
                try:
                    record = json.loads(line)
                except json.JSONDecodeError as error:
                    raise ValueError(f"Invalid candidate JSONL at line {line_number}: {error}") from error
                candidate_id = record.get("candidate_id") if isinstance(record, dict) else None
                if not isinstance(candidate_id, str):
                    raise ValueError(f"Missing candidate_id at line {line_number}")
                known_ids.add(candidate_id)

    added = 0
    deduplicated = 0
    with path.open("a", encoding="utf-8", newline="\n") as output:
        for candidate in candidates:
            candidate_id = candidate["candidate_id"]
            if candidate_id in known_ids:
                deduplicated += 1
                continue
            output.write(json.dumps(candidate, ensure_ascii=False, separators=(",", ":")) + "\n")
            known_ids.add(candidate_id)
            added += 1
    return added, deduplicated


def positive_int(value: str) -> int:
    try:
        parsed = int(value)
    except ValueError as error:
        raise argparse.ArgumentTypeError("must be an integer") from error
    if parsed <= 0:
        raise argparse.ArgumentTypeError("must be greater than zero")
    return parsed


def bounded_int(maximum: int):
    def parse(value: str) -> int:
        parsed = positive_int(value)
        if parsed > maximum:
            raise argparse.ArgumentTypeError(f"must be at most {maximum}")
        return parsed

    return parse


def parse_args(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dry-run", action="store_true", help="show candidates without writing files")
    parser.add_argument("--per-domain", type=bounded_int(100), default=3, help="maximum results per watchlist domain")
    parser.add_argument("--max-repos", type=bounded_int(100), default=30, help="maximum total candidates per run")
    parser.add_argument("--domains", help="comma-separated watchlist domains")
    return parser.parse_args(argv)


def main(argv=None):
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except (AttributeError, OSError):
        pass

    args = parse_args(argv)
    only = set(args.domains.split(",")) if args.domains else None
    unknown = (only or set()) - WATCHLIST.keys()
    if unknown:
        print("No matching domains. Desconocidos:", ", ".join(sorted(unknown)), file=sys.stderr)
        print("Disponibles:", ", ".join(WATCHLIST), file=sys.stderr)
        return 2
    domains = {k: v for k, v in WATCHLIST.items() if only is None or k in only}
    if not domains:
        print("No matching domains. Disponibles:", ", ".join(WATCHLIST), file=sys.stderr)
        return 2

    search_delay = 2.2 if TOKEN else 7.0
    if not TOKEN:
        print(
            "Sin GITHUB_TOKEN: se aplica una pausa de 7s entre búsquedas para respetar el rate limit público.",
            file=sys.stderr,
        )

    t0 = time.time()
    observed_at = datetime.now(timezone.utc).isoformat()
    report = {
        "ran_at": observed_at,
        "dry_run": args.dry_run,
        "token_configured": bool(TOKEN),
        "domains": {},
        "staged": 0,
        "deduplicated": 0,
    }
    candidates = []
    for domain, query in domains.items():
        if len(candidates) >= args.max_repos:
            break
        dstat = {"found": 0, "staged": 0, "deduplicated": 0, "errors": []}
        try:
            url = ("https://api.github.com/search/repositories?q="
                   + urllib.parse.quote(query)
                   + f"&sort=stars&order=desc&per_page={min(args.per_domain, args.max_repos - len(candidates))}")
            if report["domains"]:
                time.sleep(search_delay)
            body = gh_json(url)
            items = body.get("items", [])
            if not isinstance(items, list):
                raise ValueError("GitHub search response has an invalid items field")
            dstat["found"] = len(items)
            dstat["total_count"] = body.get("total_count")
        except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError, json.JSONDecodeError, ValueError) as error:
            dstat["errors"].append(f"search: {error}")
            report["domains"][domain] = dstat
            print(f"[{domain}] search error: {error}", file=sys.stderr)
            continue

        for item in items[:args.max_repos - len(candidates)]:
            try:
                candidate = repo_digest(item, domain, observed_at)
            except (TypeError, ValueError) as error:
                dstat["errors"].append(f"candidate: {error}")
                continue
            candidates.append(candidate)
            dstat["staged"] += 1
            print(
                f"  {'[dry] ' if args.dry_run else ''}{candidate['observation']['repository']} "
                f"★{candidate['observation']['stars']} license={candidate['source']['license_spdx'] or 'unknown'}"
            )
        report["domains"][domain] = dstat
        print(f"[{domain}] found={dstat['found']} staged={dstat['staged']} errors={len(dstat['errors'])}", flush=True)

    if not args.dry_run:
        report["staged"], report["deduplicated"] = append_candidates(candidates)
    report["elapsed_s"] = round(time.time() - t0, 1)
    print(
        f"\n{'Candidatos listos para revisión' if args.dry_run else 'Candidatos staged'}: "
        f"{report['staged'] if not args.dry_run else len(candidates)}; "
        f"deduplicados: {report['deduplicated']}"
    )
    if not args.dry_run:
        OUT_DIR.mkdir(parents=True, exist_ok=True)
        safe_timestamp = observed_at.replace(":", "").replace("-", "")
        out = OUT_DIR / f"github_harvest-{safe_timestamp}.json"
        out.write_text(json.dumps(report, indent=1, ensure_ascii=False), encoding="utf-8")
        print(f"Reporte: {out} ({report['elapsed_s']}s)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
