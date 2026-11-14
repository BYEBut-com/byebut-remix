#!/usr/bin/env python3
"""GitHub Repo Harvester — baja los top repos públicos por vertical ByeBut
y los destila como records SFT en el knowledge battery.

Qué hace:
  1. Por cada dominio de la watchlist (el mismo mapa que battery_regulator),
     corre GitHub Search API (`sort=stars`) y toma el top-N repos.
  2. Por repo: metadata (stars, license SPDX, topics, language, pushed_at),
     README (extracto ~800 chars limpio) y breakdown de lenguajes.
  3. Cada repo → POST /api/v1/battery/record con:
       query   = "github_top_repo:<owner>/<repo>"   (dedup natural por query)
       domain  = dominio watchlist (vertical:esg, agents:prediction, ...)
       source  = "github_harvest"
       file    = "github_repos"  → self_generated/github_repos.jsonl
       confidence = 0.6

Rate limits GitHub (honestos):
  - Sin token: search 10 req/min, core 60 req/h  → MUY lento, usar --dry-run
    o poquísimos dominios.
  - Con GITHUB_TOKEN env: search 30 req/min, core 5000 req/h →.
  El script auto-throttlea según haya token o no.

Licencias: SOLO se persiste metadata + extracto de README (hechos del repo:
qué es, cómo se llama, licencia, topics). NO se clona código ni se redistribuye
contenido — los README tienen sus propias licencias y las extraemos como
señal de conocimiento, no como corpus de código.

Uso:
    python scripts/github_harvest.py --dry-run                 # ver qué haría
    python scripts/github_harvest.py --domains vertical:esg    # un dominio
    python scripts/github_harvest.py --per-domain 3 --max-repos 30
    GITHUB_TOKEN=ghp_... python scripts/github_harvest.py      # full run

Salida: reporte por dominio (found/recorded/deduped/errors) + JSON en
reports/autonomy/github_harvest-<ts>.json
"""
import json
import os
import sys
import time
import urllib.parse
import urllib.request
import base64
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "reports" / "autonomy"
PRED_URL = os.environ.get("PRED_URL", "http://localhost:8087")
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


def clean_readme(text: str, max_chars: int = 800) -> str:
    """README → extracto limpio: salta badges/html/headers, une líneas."""
    lines = []
    for l in text.splitlines():
        l = l.strip()
        if not l or l.startswith("<") or l.startswith("!") or l.startswith("#"):
            if l.startswith("#") and len(lines) < 3:
                pass  # título ok pero no lo queremos como línea
            continue
        if l.startswith("[") and "](" in l:  # links markdown → solo texto
            l = l.split("](")[0].lstrip("[")
        lines.append(l)
        if sum(len(x) for x in lines) > max_chars:
            break
    out = " ".join(lines)
    return out[:max_chars]


def repo_digest(item: dict, domain: str) -> dict:
    """Metadata del search + README + languages → record SFT."""
    full = item["full_name"]
    digest = {
        "repo": full,
        "url": item.get("html_url"),
        "description": item.get("description"),
        "stars": item.get("stargazers_count"),
        "language": item.get("language"),
        "license": (item.get("license") or {}).get("spdx_id"),
        "topics": item.get("topics", []),
        "pushed_at": item.get("pushed_at"),
        "open_issues": item.get("open_issues_count"),
        "domain": domain,
    }
    # README (best effort — muchos repos no tienen o es muy grande)
    try:
        raw = gh_get(f"/repos/{full}/readme", accept="application/vnd.github.raw")
        digest["readme_excerpt"] = clean_readme(raw.decode("utf-8", "replace"))
    except Exception:
        pass
    # Languages breakdown (barato, 1 call)
    try:
        langs = gh_json(f"/repos/{full}/languages")
        digest["languages"] = dict(sorted(langs.items(), key=lambda kv: -kv[1])[:5])
    except Exception:
        pass
    return digest


def battery_record(payload: dict, timeout=20) -> dict:
    req = urllib.request.Request(
        f"{PRED_URL}/api/v1/battery/record",
        data=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read())


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

    args = sys.argv[1:]
    dry = "--dry-run" in args
    per_domain = 3
    if "--per-domain" in args:
        per_domain = int(args[args.index("--per-domain") + 1])
    only = None
    if "--domains" in args:
        only = set(args[args.index("--domains") + 1].split(","))

    domains = {k: v for k, v in WATCHLIST.items() if only is None or k in only}
    if not domains:
        print("No matching domains. Disponibles:", ", ".join(WATCHLIST), file=sys.stderr)
        sys.exit(2)

    # Throttle: sin token search=10/min → 7s entre searches; core=60/h → 62s!
    # Con token: search=30/min → 2.2s; core=5000/h → 0.8s.
    search_delay = 2.2 if TOKEN else 7.0
    core_delay = 0.8 if TOKEN else 62.0
    if not TOKEN:
        print("⚠️  Sin GITHUB_TOKEN: rate limit agresivo (60 core req/h). "
              "Esto va a tardar MUCHO o fallar. Seteá GITHUB_TOKEN para el run real.", file=sys.stderr)

    t0 = time.time()
    report = {"ran_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
              "dry_run": dry, "token": bool(TOKEN), "domains": {}}

    searches_done = 0
    for domain, query in domains.items():
        dstat = {"query": query, "found": 0, "recorded": 0, "deduped": 0, "errors": []}
        try:
            url = ("https://api.github.com/search/repositories?q="
                   + urllib.parse.quote(query)
                   + f"&sort=stars&order=desc&per_page={per_domain}")
            if searches_done:
                time.sleep(search_delay)
            searches_done += 1
            body = gh_json(url)
            items = body.get("items", [])
            dstat["found"] = len(items)
            dstat["total_count"] = body.get("total_count")
        except Exception as e:
            dstat["errors"].append(f"search: {e}")
            report["domains"][domain] = dstat
            print(f"[{domain}] search error: {e}", file=sys.stderr)
            continue

        for item in items:
            full = item["full_name"]
            try:
                digest = repo_digest(item, domain)
            except Exception as e:
                dstat["errors"].append(f"{full}: digest {e}")
                continue
            if dry:
                dstat["recorded"] += 1
                print(f"  [dry] {full} ★{item.get('stargazers_count')} — {item.get('description','')[:70]}")
                continue
            payload = {
                "query": f"github_top_repo:{full}",
                "output": digest,
                "domain": domain,
                "confidence": 0.6,
                "source": "github_harvest",
                "file": "github_repos",
                "dedup_key": f"{domain}:{full}",
                "metadata": {"stars": item.get("stargazers_count"),
                             "license": digest.get("license"),
                             "harvested_at": report["ran_at"]},
            }
            try:
                res = battery_record(payload)
                if res.get("deduplicated"):
                    dstat["deduped"] += 1
                else:
                    dstat["recorded"] += 1
            except Exception as e:
                dstat["errors"].append(f"{full}: record {e}")
            time.sleep(core_delay)
        report["domains"][domain] = dstat
        print(f"[{domain}] found={dstat['found']} recorded={dstat['recorded']} "
              f"deduped={dstat['deduped']} errors={len(dstat['errors'])}", flush=True)

    report["elapsed_s"] = round(time.time() - t0, 1)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out = OUT_DIR / f"github_harvest-{report['ran_at'].replace(':','').replace('-','')}.json"
    out.write_text(json.dumps(report, indent=1, ensure_ascii=False), encoding="utf-8")
    print(f"\nReporte: {out} ({report['elapsed_s']}s)")


if __name__ == "__main__":
    main()
