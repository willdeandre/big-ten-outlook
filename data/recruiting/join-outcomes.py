"""
join-outcomes.py — pair each historical recruit with their actual freshman season.

Input  : data/recruiting/historical-recruiting-data.csv  (RSCI top-100, classes 2017–2025)
         data/recruiting/outcomes/torvik_YYYY.csv          (all D1 player-seasons)
Output : data/recruiting/recruit-outcomes.csv              (one row per recruit)

Design decisions (confirmed with the user):
  • Outcome = FRESHMAN-season production (matches what we predict for incoming freshmen).
  • Fit scope is NATIONAL (every recruit, regardless of school) — handled downstream.
  • No-shows (ranked recruits with no D1 freshman season: reclass abroad, prep, redshirt,
    injury, true bust) are KEPT and marked replacement-level, so high ranks don't get
    credit only for the players who actually panned out (no survivorship bias).

A class-year-C recruit plays their freshman season in Torvik year C+1
(year=2022 ⇒ the 2021-22 season).
"""

import csv
import os
import re
import unicodedata

HERE = os.path.dirname(os.path.abspath(__file__))
RECRUITS = os.path.join(HERE, "historical-recruiting-data.csv")
OUT_DIR = os.path.join(HERE, "outcomes")
OUT = os.path.join(HERE, "recruit-outcomes.csv")

# Torvik getadvstats column indices (0-based), verified against known freshmen.
TV_NAME, TV_TEAM, TV_MIN, TV_CLASS, TV_BPM, TV_OBPM, TV_DBPM = 0, 1, 4, 25, 50, 51, 52

# Blocks appear newest-first in the source file; ranks reset to 1 at each boundary.
BLOCK_YEARS = [2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018, 2017]

SUFFIXES = {"jr", "sr", "ii", "iii", "iv", "v"}


def norm(s: str) -> str:
    """Match value.ts norm(): lowercase, strip accents, st./saint→st, drop punctuation."""
    s = unicodedata.normalize("NFD", s or "")
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    s = s.lower()
    s = re.sub(r"\bst\.?\b", "st", s)
    s = re.sub(r"\bstate\b", "st", s)  # recruiting CSV spells out "State"; Torvik uses "St."
    s = re.sub(r"\bsaint\b", "st", s)
    s = re.sub(r"[^a-z0-9 ]+", " ", s)  # drop quotes/asterisks/hyphens/periods etc.
    s = re.sub(r"\s+", " ", s).strip()
    return s


def _strip_suffix(toks):
    toks = list(toks)
    while toks and toks[-1] in SUFFIXES:
        toks.pop()
    return toks


def name_key(s: str) -> str:
    """Normalized name with trailing generational suffix removed (Marvin Bagley III → marvin bagley)."""
    return " ".join(_strip_suffix(norm(s).split()))


def name_keys(s: str):
    """All plausible keys for a recruit, including a quoted nickname (Arious "Ace" Bailey → ace bailey)."""
    keys = [name_key(s)]
    nick = re.search(r"[\"'’]([A-Za-z]+)[\"'’]", s)  # a quoted nickname
    if nick:
        nk = norm(nick.group(1))
        toks = _strip_suffix(norm(s).split())  # nick is already a bare token here
        if nk in toks:  # nickname replaces the given name → nick + everything after it
            keys.append(" ".join([nk] + toks[toks.index(nk) + 1:]))
    return list(dict.fromkeys(k for k in keys if k))


def fnum(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


# ── parse the recruiting file into recruit dicts ────────────────────────────────
def parse_recruits():
    recruits = []
    block_idx = -1
    year = None
    with open(RECRUITS, newline="", encoding="utf-8-sig") as f:
        for row in csv.reader(f):
            if not row or not row[0].strip():
                continue
            rsci_raw = row[0].strip()
            if rsci_raw.upper() == "RSCI":  # global or per-block header
                continue
            rsci = int(rsci_raw) if rsci_raw.isdigit() else None
            if rsci is None:
                continue
            if rsci == 1:  # rank reset → new class block
                block_idx += 1
                year = BLOCK_YEARS[block_idx] if block_idx < len(BLOCK_YEARS) else None
            name = (row[5] if len(row) > 5 else "").strip()
            if not name:
                continue
            # Anchor on the height cell (the one with a foot/inch mark); Pos/City/College follow it.
            h = next((i for i, c in enumerate(row) if re.search(r"\d\s*['’\"]", c)), None)
            pos = ht = college = ""
            if h is not None:
                ht = row[h].strip()
                pos = row[h + 1].strip() if len(row) > h + 1 else ""
                college = row[h + 3].strip() if len(row) > h + 3 else ""
            recruits.append({
                "rsci": rsci, "class_year": year, "name": name,
                "pos": pos, "height": ht, "college": college,
            })
    return recruits


# ── index every Torvik season by (year, name_key) ───────────────────────────────
def load_torvik():
    by_year = {}
    for fname in os.listdir(OUT_DIR):
        m = re.match(r"torvik_(\d{4})\.csv", fname)
        if not m:
            continue
        yr = int(m.group(1))
        idx, by_team = {}, {}
        with open(os.path.join(OUT_DIR, fname), newline="", encoding="utf-8") as f:
            for row in csv.reader(f):
                if len(row) <= TV_DBPM:
                    continue
                rec = {
                    "name": row[TV_NAME], "team": row[TV_TEAM], "cls": row[TV_CLASS].strip(),
                    "min": fnum(row[TV_MIN]), "bpm": fnum(row[TV_BPM]),
                    "obpm": fnum(row[TV_OBPM]), "dbpm": fnum(row[TV_DBPM]),
                }
                idx.setdefault(name_key(row[TV_NAME]), []).append(rec)
                by_team.setdefault(norm(row[TV_TEAM]), []).append(rec)
        by_year[yr] = {"name": idx, "team": by_team}
    return by_year


def pick(cands, college):
    """Choose the best freshman row among same-name candidates."""
    fr = [c for c in cands if c["cls"] == "Fr"]
    pool = fr or cands
    tm = [c for c in pool if norm(c["team"]) == norm(college)]
    if tm:  # same name + same school = confident
        return max(tm, key=lambda c: c["min"] or 0), "team"
    if len(pool) == 1:  # unique name nationally → school-name spelling mismatch
        return pool[0], "name_unique"
    return None, "ambiguous"  # common name, no school match → cannot resolve


def _lev(a, b):
    if a == b:
        return 0
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[-1] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return prev[-1]


def team_fallback(year_idx, college, rname):
    """Last resort within the committed school: match by last name + first initial.
    Allows a 1-char typo on the last name (TyTy Washinton↔Washington, Tshebwe↔Tshiebwe)."""
    roster = year_idx["team"].get(norm(college))
    if not roster:
        return None, ""
    rt = _strip_suffix(norm(rname).split())
    if not rt:
        return None, ""
    last, init = rt[-1], rt[0][0]
    def lt(c):
        return _strip_suffix(norm(c["name"]).split())
    hits = [c for c in roster if (t := lt(c)) and t[-1] == last and t[0][0] == init]
    mt = "team_lastname"
    if not hits:  # tolerate a single-character misspelling on the last name
        hits = [c for c in roster if (t := lt(c)) and t[0][0] == init
                and len(t[-1]) >= 4 and _lev(t[-1], last) <= 1]
        mt = "team_fuzzy"
    fr = [c for c in hits if c["cls"] == "Fr"]
    pool = fr or hits
    if len(pool) == 1:
        return pool[0], mt
    return None, ""


# colleges that mean "never played D1 as a freshman by choice" — a pro/overseas path,
# not a college-freshman outcome. These are EXCLUDED from the fit (not floored), since
# they were too good for college, the opposite of the survivorship-bias case we guard against.
PRO_PATH = re.compile(r"\b(pro|nba|g[\s-]?league|ignite|overtime|overseas|australia|nbl|euro)\b", re.I)


def classify_noshow(college):
    c = (college or "").strip()
    if not c or PRO_PATH.search(c):
        return "pro_path"  # blank or explicit pro/overseas destination
    return "no_show_d1"  # committed to a D1 school but never logged a freshman season


def main():
    recruits = parse_recruits()
    tv = load_torvik()
    rows, matched = [], 0
    for r in recruits:
        cy = r["class_year"]
        status, mt, hit = "no_show", "", None
        if cy is not None:
            # freshman season is C+1; allow C+2 (late qualifier) / C (reclass up) as fallback
            for yr in (cy + 1, cy + 2, cy):
                yidx = tv.get(yr)
                if not yidx:
                    continue
                cands = [c for k in name_keys(r["name"]) for c in yidx["name"].get(k, [])]
                hit, mt = pick(cands, r["college"]) if cands else (None, "")
                if not hit:  # name didn't resolve → try school + last-name + initial
                    hit, mt = team_fallback(yidx, r["college"], r["name"])
                if hit:
                    status = "matched" if yr == cy + 1 else "matched_offyear"
                    matched += 1
                    break
        outcome_class = "freshman" if hit else classify_noshow(r["college"])
        rows.append({
            "rsci": r["rsci"], "class_year": cy, "fr_season": (cy + 1) if cy else "",
            "name": r["name"], "college": r["college"], "pos": r["pos"], "height": r["height"],
            "status": status, "outcome_class": outcome_class, "match_type": mt,
            "torvik_team": hit["team"] if hit else "",
            "min_pct": hit["min"] if hit else "",
            "bpm": hit["bpm"] if hit else "",
            "obpm": hit["obpm"] if hit else "",
            "dbpm": hit["dbpm"] if hit else "",
        })
    cols = ["rsci", "class_year", "fr_season", "name", "college", "pos", "height",
            "status", "outcome_class", "match_type", "torvik_team", "min_pct", "bpm", "obpm", "dbpm"]
    with open(OUT, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=cols)
        w.writeheader()
        w.writerows(rows)

    n = len(rows)
    print(f"recruits parsed     : {n}")
    print(f"matched to freshman : {matched}  ({matched/n*100:.1f}%)")
    print(f"no-show (no D1 fr.) : {n - matched}  ({(n-matched)/n*100:.1f}%)")
    print(f"→ {OUT}")
    # quick sanity: matches per class
    from collections import Counter
    by = Counter((r["class_year"], r["status"] != "no_show") for r in rows)
    for y in sorted({r["class_year"] for r in rows if r["class_year"]}):
        print(f"   {y}: {by[(y, True)]:3d} matched / {by[(y, True)] + by[(y, False)]:3d}")


if __name__ == "__main__":
    main()
