#!/usr/bin/env python3
"""
Scrape 247Sports scouting bios + headshots for Big Ten 2026 recruits.

Why: freshmen recruits have no college box scores, so they're excluded from the
team scouting cards (lib/models.ts). Their 247Sports scouting evaluation is the
only "scouting" signal we have — this pulls that prose so it can be run through
NLP to infer the same dimensions the box-score cards use (shooting, rim/driving,
offensive rebounding/glass, playmaking, ball security).

Source of player IDs: a saved 247Sports recruit-rankings HTML page. Each ranked
player's profile link (/player/<slug>-<id>/) is embedded in that file, so we
don't have to guess the numeric player IDs. We then keep only the players who
appear in data/recruiting/bigten_2026_commits.csv.

Usage:
  python3 scrape-recruit-bios.py "/path/to/2026 Top Basketball Recruits.html"

Output: data/recruiting/recruit-bios.json
"""
import re, sys, csv, json, time, html as ht, urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
COMMITS_CSV = HERE / "bigten_2026_commits.csv"
OUT_JSON = HERE / "recruit-bios.json"
UA = ("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/120.0 Safari/537.36")
DELAY_S = 2.0  # be polite between requests


def namekey(n: str) -> str:
    return re.sub(r"[^a-z]", "", n.lower())


def player_links(html_path: Path) -> dict:
    """Map name-key -> (player_id, slug, path) from a saved rankings page."""
    html = html_path.read_text(encoding="utf-8", errors="ignore")
    out = {}
    for path in sorted(set(re.findall(r'href="(/player/[a-z0-9-]+/)"', html, re.I))):
        m = re.match(r"/player/(.+)-(\d+)/", path)
        if not m:
            continue
        out[namekey(m.group(1).replace("-", " "))] = (m.group(2), m.group(1), path)
    return out


def match_bigten(links: dict):
    """Return (matched, unmatched) Big Ten commits against the link index."""
    rows = list(csv.DictReader(COMMITS_CSV.open(encoding="utf-8-sig")))
    matched, unmatched = [], []
    for r in rows:
        nk = namekey(r["Player"])
        hit = links.get(nk)
        if not hit:  # loose containment fallback (handles truncated names)
            cand = [k for k in links if nk and (nk in k or k in nk)]
            hit = links[cand[0]] if len(cand) == 1 else None
        (matched if hit else unmatched).append((r, hit))
    return matched, unmatched


def fetch(path: str) -> str:
    req = urllib.request.Request("https://247sports.com" + path, headers={"User-Agent": UA})
    return urllib.request.urlopen(req, timeout=30).read().decode("utf-8", "ignore")


def parse_page(html: str) -> dict:
    bio, img, evaluated, evaluator = "", "", "", ""
    m = re.search(r'<section class="evaluation">(.*?)</section>', html, re.S)
    if m:
        bio = ht.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", m.group(1)))).strip()
    m = re.search(r'"image"\s*:\s*"([^"]+)"', html)  # JSON-LD Person headshot
    if m:
        img = m.group(1)
    m = re.search(r"<h4>Evaluated\s*([\d/]+)</h4>", html)
    if m:
        evaluated = m.group(1)
    m = re.search(r'<b class="text">([^<]+)</b>', html)
    if m:
        evaluator = m.group(1).strip()
    return {"bio": bio, "headshot": img, "evaluated": evaluated, "evaluator": evaluator}


def main():
    if len(sys.argv) < 2:
        sys.exit("usage: scrape-recruit-bios.py <rankings.html>")
    links = player_links(Path(sys.argv[1]).expanduser())
    matched, unmatched = match_bigten(links)
    print(f"{len(matched)} Big Ten commits matched, {len(unmatched)} unmatched "
          f"(outside the rankings file's top players)")

    records = []
    for i, (row, hit) in enumerate(matched, 1):
        pid, slug, path = hit
        try:
            data = parse_page(fetch(path))
        except Exception as e:
            print(f"  [{i:2}/{len(matched)}] {row['Player']:24} FETCH ERROR {e}")
            data = {"bio": "", "headshot": "", "evaluated": "", "evaluator": ""}
        records.append({
            "name": row["Player"],
            "college": row["College"],
            "position": row.get("Position", ""),
            "composite_rank": row.get("Composite_Rank", ""),
            "player_id": pid,
            "slug": slug,
            "url": "https://247sports.com" + path,
            **data,
        })
        flag = f"{len(data['bio'])}c" if data["bio"] else "NO BIO"
        print(f"  [{i:2}/{len(matched)}] {row['Player']:24} {row['College']:14} {flag}")
        time.sleep(DELAY_S)

    OUT_JSON.write_text(json.dumps(records, indent=2, ensure_ascii=False))
    with_bio = sum(1 for r in records if r["bio"])
    with_img = sum(1 for r in records if r["headshot"])
    print(f"\nWrote {len(records)} records to {OUT_JSON.relative_to(HERE.parent.parent)}")
    print(f"  bios: {with_bio}/{len(records)}   headshots: {with_img}/{len(records)}")


if __name__ == "__main__":
    main()
