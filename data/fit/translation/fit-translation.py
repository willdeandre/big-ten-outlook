"""
fit-translation.py — fit the competition-translation coefficient k from real transfers.

lib/value.ts discounts a transfer's box production toward Big Ten level:
    projOBPM = OBPM - k*(oppDE_old - oppDE_new)   # OBPM earned vs the DEFENSES faced
    projDBPM = DBPM - k*(oppOE_new - oppOE_old)   # DBPM earned vs the OFFENSES faced
k was a hand guess (0.53, now 0.40). This fits it from data instead.

NATURAL EXPERIMENT: a transfer is the same player observed at two competition levels.
We mine every D1→D1 transfer (a player at team A in year Y, team B in Y+1) from the
BartTorvik player exports already in data/recruiting/outcomes/, attach the opponent
quality each team faced (data/fit/translation/teamresults_*.csv), and regress the CHANGE in
box production on the CHANGE in competition. The slope IS -k.

Confounds handled:
  • development  — an intercept absorbs the average year-over-year improvement
  • role change  — controls for ΔMin% and ΔUsg
  • mean revert  — controls for the prior-season level (BPM_old)
  • selection    — up-movers and down-movers fit separately (is k symmetric?)
Validation: out-of-sample RMSE predicting BPM_new, vs k=0 / 0.40 / 0.53.

NOTE: the "adjusted k" (with controls) is the cleanest causal estimate. The app, at
prediction time, only knows BPM_old + the competition gap (not the player's future
minutes/usage), so the RECOMMENDED k is the one that best predicts BPM_new out-of-sample
from BPM_old and the gap alone — reported separately.
"""

import csv
import os
import re
import unicodedata
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
PLAYERS_DIR = os.path.join(HERE, "..", "..", "recruiting", "outcomes")
OUT = os.path.join(HERE, "translation-fit.json")

TV_NAME, TV_TEAM, TV_MIN, TV_USG, TV_CLASS, TV_BPM, TV_OBPM, TV_DBPM = 0, 1, 4, 6, 25, 50, 51, 52
CLS = {"Fr": 0, "So": 1, "Jr": 2, "Sr": 3}
MIN_THRESH = 15.0  # both seasons must be rotation minutes for BPM to mean anything
YEARS = range(2018, 2027)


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


# ── opponent quality per (year, team) ───────────────────────────────────────────
def load_opp():
    opp = {}
    for y in YEARS:
        p = os.path.join(HERE, f"teamresults_{y}.csv")
        if not os.path.exists(p):
            continue
        opp[y] = {}
        for r in csv.DictReader(open(p)):
            oe, de = fnum(r.get("Opp OE")), fnum(r.get("Opp DE"))
            if oe is not None and de is not None:
                opp[y][norm(r["team"])] = (oe, de)
    return opp


# ── all player-seasons, indexed by player ───────────────────────────────────────
def load_players():
    idx = {}
    for y in YEARS:
        p = os.path.join(PLAYERS_DIR, f"torvik_{y}.csv")
        if not os.path.exists(p):
            continue
        for row in csv.reader(open(p)):
            if len(row) <= TV_DBPM:
                continue
            mn, bpm = fnum(row[TV_MIN]), fnum(row[TV_BPM])
            if mn is None or bpm is None:
                continue
            rec = {"year": y, "team": row[TV_TEAM], "min": mn, "usg": fnum(row[TV_USG]),
                   "bpm": bpm, "obpm": fnum(row[TV_OBPM]), "dbpm": fnum(row[TV_DBPM]),
                   "cls": CLS.get(row[TV_CLASS].strip())}
            idx.setdefault(norm(row[TV_NAME]), []).append(rec)
    # dedup (name, year) → keep the higher-minute stint
    for k, seasons in idx.items():
        best = {}
        for s in seasons:
            if s["year"] not in best or s["min"] > best[s["year"]]["min"]:
                best[s["year"]] = s
        idx[k] = sorted(best.values(), key=lambda s: s["year"])
    return idx


# ── mine D1→D1 transfers ────────────────────────────────────────────────────────
def mine(players, opp):
    rows = []
    for seasons in players.values():
        for a, b in zip(seasons, seasons[1:]):
            if b["year"] != a["year"] + 1:
                continue                                    # consecutive seasons only
            if norm(a["team"]) == norm(b["team"]):
                continue                                    # actually changed schools
            if a["cls"] is None or b["cls"] is None or b["cls"] not in (a["cls"], a["cls"] + 1):
                continue                                    # plausible same person (class progresses)
            if a["min"] < MIN_THRESH or b["min"] < MIN_THRESH:
                continue                                    # meaningful minutes both ends
            oa = opp.get(a["year"], {}).get(norm(a["team"]))
            ob = opp.get(b["year"], {}).get(norm(b["team"]))
            if not oa or not ob or a["usg"] is None or b["usg"] is None:
                continue
            (oeA, deA), (oeB, deB) = oa, ob
            rows.append({
                "dOBPM": b["obpm"] - a["obpm"], "dDBPM": b["dbpm"] - a["dbpm"],
                "dBPM": b["bpm"] - a["bpm"], "dMin": b["min"] - a["min"],
                "dUsg": b["usg"] - a["usg"], "exp": a["cls"],
                "bpm_old": a["bpm"], "obpm_old": a["obpm"], "dbpm_old": a["dbpm"],
                "bpm_new": b["bpm"],
                # gaps defined so POSITIVE = the new slate was TOUGHER
                "gapDef": deA - deB,      # lower DE = better defense → old minus new
                "gapOff": oeB - oeA,      # higher OE = better offense → new minus old
                "oppStrOld": oeA - deA, "oppStrNew": oeB - deB,
            })
    for r in rows:
        r["gapTotal"] = r["gapDef"] + r["gapOff"]
        r["up"] = r["oppStrNew"] > r["oppStrOld"]
    return rows


# ── OLS with std errors ─────────────────────────────────────────────────────────
def ols(y, X):
    X = np.asarray(X, float); y = np.asarray(y, float)
    beta, *_ = np.linalg.lstsq(X, y, rcond=None)
    resid = y - X @ beta
    n, p = X.shape
    sigma2 = resid @ resid / (n - p)
    cov = sigma2 * np.linalg.inv(X.T @ X)
    se = np.sqrt(np.diag(cov))
    return beta, se


def design(rows, gapkey, oldkey):
    g = np.array([r[gapkey] for r in rows])
    return np.column_stack([
        np.ones(len(rows)), g,
        [r["dMin"] for r in rows], [r["dUsg"] for r in rows],
        [r["exp"] for r in rows], [r[oldkey] for r in rows],
    ])  # cols: intercept, gap, dMin, dUsg, exp, level


def fit_k(rows, target, gapkey, oldkey):
    """Adjusted k = -slope on the competition gap, controlling for role/dev/mean-reversion."""
    beta, se = ols([r[target] for r in rows], design(rows, gapkey, oldkey))
    return -beta[1], se[1], beta[0]  # k, se(slope), intercept(development)


def rmse_pred(test, k, c=0.0):
    e = [r["bpm_new"] - (r["bpm_old"] + c - k * r["gapTotal"]) for r in test]
    return float(np.sqrt(np.mean(np.square(e))))


def main():
    opp = load_opp()
    players = load_players()
    rows = mine(players, opp)
    n = len(rows)
    print(f"transfers mined (D1→D1, both seasons ≥{MIN_THRESH:.0f}% min): {n}")
    up = [r for r in rows if r["up"]]; down = [r for r in rows if not r["up"]]
    print(f"  up-transfers (tougher): {len(up)}   down-transfers (easier): {len(down)}\n")

    # adjusted (causal) estimates
    k_pool, se_pool, dev = fit_k(rows, "dBPM", "gapTotal", "bpm_old")
    k_o, se_o, _ = fit_k(rows, "dOBPM", "gapDef", "obpm_old")
    k_d, se_d, _ = fit_k(rows, "dDBPM", "gapOff", "dbpm_old")
    k_up = fit_k(up, "dBPM", "gapTotal", "bpm_old")[0] if len(up) > 10 else float("nan")
    k_dn = fit_k(down, "dBPM", "gapTotal", "bpm_old")[0] if len(down) > 10 else float("nan")
    print("ADJUSTED k (with controls — cleanest causal estimate):")
    print(f"  pooled k = {k_pool:.3f} ± {se_pool:.3f}   (avg development bump = {dev:+.2f} BPM/yr)")
    print(f"  offense k_o = {k_o:.3f} ± {se_o:.3f}   defense k_d = {k_d:.3f} ± {se_d:.3f}")
    print(f"  up-movers k = {k_up:.3f}   down-movers k = {k_dn:.3f}   (symmetry check)\n")

    # predictive k (out-of-sample, only info the app has at predict time: bpm_old + gap)
    test = [r for i, r in enumerate(rows) if i % 4 == 0]
    train = [r for i, r in enumerate(rows) if i % 4 != 0]
    # fit k (+dev constant) on train by simple regression of dBPM on gapTotal
    bt, _ = ols([r["dBPM"] for r in train], np.column_stack([np.ones(len(train)), [r["gapTotal"] for r in train]]))
    c_fit, k_fit = bt[0], -bt[1]
    # fit k through origin (no dev constant — matches the app's current form)
    g = np.array([r["gapTotal"] for r in train]); k_noC = -float((g @ [r["dBPM"] for r in train]) / (g @ g))
    print("OUT-OF-SAMPLE prediction of BPM_new (test n=%d), RMSE:" % len(test))
    cand = {"no translation (k=0)": (0.0, 0.0), "k=0.40 (current)": (0.40, 0.0),
            "k=0.53 (old)": (0.53, 0.0), f"fitted k={k_noC:.2f} (no dev)": (k_noC, 0.0),
            f"fitted k={k_fit:.2f} + dev {c_fit:+.2f}": (k_fit, c_fit)}
    for label, (k, c) in cand.items():
        print(f"  {label:<34} RMSE = {rmse_pred(test, k, c):.3f}")

    import json
    json.dump({
        "n_transfers": n, "min_threshold": MIN_THRESH,
        "adjusted": {"k_pooled": round(k_pool, 4), "se": round(se_pool, 4),
                     "k_offense": round(k_o, 4), "k_defense": round(k_d, 4),
                     "development_bpm_per_yr": round(dev, 4),
                     "k_up": round(k_up, 4), "k_down": round(k_dn, 4)},
        "predictive": {"k_no_dev": round(k_noC, 4), "k_with_dev": round(k_fit, 4),
                       "dev_constant": round(c_fit, 4),
                       "oos_rmse": {label: round(rmse_pred(test, k, c), 4) for label, (k, c) in cand.items()}},
        "source": "BartTorvik player seasons + team_results 2018-2026; D1→D1 transfers",
    }, open(OUT, "w"), indent=2)
    print(f"\n→ {OUT}")


if __name__ == "__main__":
    main()
