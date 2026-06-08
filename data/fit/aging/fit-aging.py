"""
fit-aging.py — fit the returning-player aging curve (how BPM changes year-to-year).

projectTeam currently carries returners at last year's BPM, FLAT — no development, no
mean-reversion. This fits the season-over-season change on players who stayed at the
SAME school in consecutive years (the clean complement of the transfer study, with no
competition change to confound it).

Model:
    BPM_next = α(class_this) + β · BPM_this

  • α(class_this) — the development bump for each class transition (Fr→So, So→Jr, Jr→Sr).
    Younger players improve more; the bump tapers with age.
  • β (< 1)       — mean-reversion: extreme seasons regress toward the mean. A +10 freshman
    gives some back; a −4 bounces up.

Data: every D1 player-season 2018–2026 (data/recruiting/outcomes/torvik_*.csv), already local.
Validation: out-of-sample RMSE predicting BPM_next, vs the flat carry-forward the app uses now.

Output: data/fit/aging/aging-fit.json  (consumed by lib/models.ts)
"""

import csv
import json
import os
import re
import unicodedata
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
PLAYERS_DIR = os.path.join(HERE, "..", "..", "recruiting", "outcomes")
OUT = os.path.join(HERE, "aging-fit.json")

TV_NAME, TV_TEAM, TV_MIN, TV_CLASS, TV_BPM = 0, 1, 4, 25, 50
CLS = {"Fr": 0, "So": 1, "Jr": 2, "Sr": 3}
TRANS = {0: "Fr->So", 1: "So->Jr", 2: "Jr->Sr"}  # keyed on class_this
MIN_THRESH = 10.0
YEARS = range(2018, 2027)
BPM_CLIP = (-15.0, 20.0)


def norm(s):
    s = unicodedata.normalize("NFD", s or "")
    s = "".join(c for c in s if unicodedata.category(c) != "Mn").lower()
    s = re.sub(r"\bst\.?\b", "st", s)
    s = re.sub(r"\bstate\b", "st", s)
    s = re.sub(r"[^a-z0-9 ]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def fnum(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def load_players():
    idx = {}
    for y in YEARS:
        p = os.path.join(PLAYERS_DIR, f"torvik_{y}.csv")
        if not os.path.exists(p):
            continue
        for row in csv.reader(open(p)):
            if len(row) <= TV_BPM:
                continue
            mn, bpm = fnum(row[TV_MIN]), fnum(row[TV_BPM])
            if mn is None or bpm is None:
                continue
            idx.setdefault(norm(row[TV_NAME]), []).append(
                {"year": y, "team": row[TV_TEAM], "min": mn,
                 "bpm": max(min(bpm, BPM_CLIP[1]), BPM_CLIP[0]),  # winsorize
                 "cls": CLS.get(row[TV_CLASS].strip())})
    # dedup (name, year) → higher-minute stint
    for k, seasons in idx.items():
        best = {}
        for s in seasons:
            if s["year"] not in best or s["min"] > best[s["year"]]["min"]:
                best[s["year"]] = s
        idx[k] = sorted(best.values(), key=lambda s: s["year"])
    return idx


def mine(players):
    """Same-school consecutive seasons with a normal class progression (Fr→So→Jr→Sr)."""
    rows = []
    for seasons in players.values():
        for a, b in zip(seasons, seasons[1:]):
            if b["year"] != a["year"] + 1:
                continue
            if norm(a["team"]) != norm(b["team"]):
                continue                                  # stayed at the same school
            if a["cls"] is None or b["cls"] is None or b["cls"] != a["cls"] + 1:
                continue                                  # genuine one-year progression
            if a["cls"] not in TRANS:
                continue                                  # Fr/So/Jr starting class only
            if a["min"] < MIN_THRESH or b["min"] < MIN_THRESH:
                continue
            rows.append({"trans": a["cls"], "bpm_this": a["bpm"], "bpm_next": b["bpm"]})
    return rows


def main():
    rows = mine(load_players())
    n = len(rows)
    print(f"same-school consecutive seasons (both ≥{MIN_THRESH:.0f}% min): {n}")
    for t in (0, 1, 2):
        g = [r for r in rows if r["trans"] == t]
        d = np.mean([r["bpm_next"] - r["bpm_this"] for r in g])
        print(f"  {TRANS[t]:<8} n={len(g):4d}   mean ΔBPM = {d:+.2f}")

    # design: shared slope β (mean-reversion) + one intercept per transition (development)
    X = np.column_stack([
        [r["bpm_this"] for r in rows],                 # β
        *[[1.0 if r["trans"] == t else 0.0 for r in rows] for t in (0, 1, 2)],  # α per transition
    ])
    y = np.array([r["bpm_next"] for r in rows], float)
    beta, *_ = np.linalg.lstsq(X, y, rcond=None)
    b, aFr, aSo, aJr = beta
    alpha = {"Fr": round(aFr, 4), "So": round(aSo, 4), "Jr": round(aJr, 4)}
    print(f"\nFIT: BPM_next = α(class) + {b:.3f}·BPM_this")
    print(f"  α  Fr→So={aFr:+.2f}  So→Jr={aSo:+.2f}  Jr→Sr={aJr:+.2f}   β (mean-reversion)={b:.3f}")

    # what the curve does to a few example prior-season BPMs
    print(f"\n{'BPM_this':>9} {'Fr→So':>7} {'So→Jr':>7} {'Jr→Sr':>7}   (projected BPM_next)")
    for x in (-4, 0, 4, 8, 12):
        print(f"{x:>9} {aFr + b*x:>7.1f} {aSo + b*x:>7.1f} {aJr + b*x:>7.1f}")

    # out-of-sample validation vs the flat carry-forward (the current app behavior)
    test = [r for i, r in enumerate(rows) if i % 4 == 0]
    train = [r for i, r in enumerate(rows) if i % 4 != 0]
    Xtr = np.column_stack([[r["bpm_this"] for r in train],
                           *[[1.0 if r["trans"] == t else 0.0 for r in train] for t in (0, 1, 2)]])
    btr, *_ = np.linalg.lstsq(Xtr, np.array([r["bpm_next"] for r in train], float), rcond=None)
    def pred(r):
        return btr[0] * r["bpm_this"] + btr[1 + r["trans"]]
    rmse_age = np.sqrt(np.mean([(r["bpm_next"] - pred(r)) ** 2 for r in test]))
    rmse_flat = np.sqrt(np.mean([(r["bpm_next"] - r["bpm_this"]) ** 2 for r in test]))
    print(f"\nOUT-OF-SAMPLE RMSE predicting BPM_next (test n={len(test)}):")
    print(f"  flat carry-forward (current app): {rmse_flat:.3f}")
    print(f"  aging model:                      {rmse_age:.3f}   ({(1-rmse_age/rmse_flat)*100:.1f}% better)")

    json.dump({
        "form": "alpha[class_this] + beta * bpm_this",
        "beta": round(float(b), 4),
        "alpha": alpha,
        "n": n,
        "bpm_clip": list(BPM_CLIP),
        "oos_rmse": {"flat": round(float(rmse_flat), 4), "aging": round(float(rmse_age), 4)},
        "note": "fit on same-school consecutive D1 seasons, both >=10% min; Sr/unknown class fall back to Jr->Sr alpha",
        "source": "data/recruiting/outcomes/torvik_*.csv (2018-2026)",
    }, open(OUT, "w"), indent=2)
    print(f"\n→ {OUT}")


if __name__ == "__main__":
    main()
