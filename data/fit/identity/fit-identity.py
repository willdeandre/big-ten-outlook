"""
fit-identity.py — fit the offensive-identity shrinkage factor λ (Model 2d).

projectedOffensiveIdentity projects a team's four factors from last year's actual
standing plus the CHANGE in its minutes/usage-weighted roster signal, shrunk by a
hand-set λ = 0.6:

    z_proj = z_now + λ · (projSignal − lastSignal) / σ_signal

λ is the one knob in that model that was never fit on data. This fits it on the
historical seasons, and tests the hypothesis that the right amount of shrinkage
depends on roster CONTINUITY (λ should be larger when more of the team returns).

Factor: eFG%. Of the four factors it's the only one we can rebuild as a TRUE team
value from player-season box files, exactly:

    teamEFG = Σ_players (playerEFG · FGA) / Σ_players FGA
            = Σ (FGM + 0.5·3PM) / Σ FGA

so the actual team factor is independent of the (usage-weighted) roster SIGNAL,
which is the whole point — λ measures the gap between the two.

Cross-year machinery mirrors fit-aging.py / fit-translation.py: a player's "prior
line" is their season the year before (returners' last-year rates, transfers' old-
school rates); true freshmen have no prior season and are excluded — matching how
the app builds projSignal.

Data: data/recruiting/outcomes/torvik_*.csv (every D1 player-season 2018–2026).
Output: data/fit/identity/identity-fit.json (consumed by lib/models.ts).
"""

import csv
import json
import os
import re
import unicodedata
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
PLAYERS_DIR = os.path.join(HERE, "..", "..", "recruiting", "outcomes")
OUT = os.path.join(HERE, "identity-fit.json")

TV_NAME, TV_TEAM, TV_MIN, TV_USG, TV_CLASS = 0, 1, 4, 6, 25
EFG_CANDIDATES = (7, 8)  # eFG / TS sit here; detection picks whichever the shots reproduce
YEARS = range(2018, 2027)
MIN_FLOOR = 1.0  # ignore sub-1% phantom lines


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


def load_raw():
    """All player-seasons as raw rows, plus the set of (made,att,pct) triples per row."""
    rows = []
    for y in YEARS:
        p = os.path.join(PLAYERS_DIR, f"torvik_{y}.csv")
        if not os.path.exists(p):
            continue
        for r in csv.reader(open(p)):
            if len(r) <= TV_CLASS:
                continue
            rows.append((y, r))
    return rows


def find_triples(r):
    """Indices i where (r[i], r[i+1], r[i+2]) = (made, att, pct) with made/att == pct."""
    out = []
    for i in range(len(r) - 2):
        made, att, pct = fnum(r[i]), fnum(r[i + 1]), fnum(r[i + 2])
        if made is None or att is None or pct is None:
            continue
        if att <= 0 or made < 0 or pct < 0 or pct > 1:
            continue
        if abs(made / att - pct) < 0.01:
            out.append(i)
    return out


def detect_columns(rows):
    """Find (eFG index, 2P-triple index, 3P-triple index) by reproducing the stated eFG.

    eFG = (2PM + 1.5·3PM) / (2PA + 3PA). Search candidate triple pairs (a=2P, b=3P)
    and eFG column; pick the combo with the lowest reproduction error.
    """
    # tally triple positions that validate often
    from collections import Counter
    freq = Counter()
    sample = [r for _, r in rows[:6000]]
    for r in sample:
        for i in find_triples(r):
            freq[i] += 1
    common = [i for i, c in freq.most_common(12) if c > len(sample) * 0.3]

    best = None
    for efg_col in EFG_CANDIDATES:
        for a in common:           # candidate 2P triple
            for b in common:       # candidate 3P triple
                if a == b:
                    continue
                errs = []
                for r in sample:
                    efg = fnum(r[efg_col])
                    am, aa = fnum(r[a]), fnum(r[a + 1])
                    bm, ba = fnum(r[b]), fnum(r[b + 1])
                    if None in (efg, am, aa, bm, ba) or (aa + ba) <= 0:
                        continue
                    pred = (am + 1.5 * bm) / (aa + ba) * 100.0  # stated eFG is on a 0–100 scale
                    errs.append(abs(pred - efg))
                if len(errs) < 500:
                    continue
                mae = np.mean(errs)
                if best is None or mae < best[0]:
                    best = (mae, efg_col, a, b)
    return best


def build(rows, efg_col, col2p, col3p):
    """players[(name,year)] = dict; teams[(team_norm,year)] = actual team eFG (0–1)."""
    players, fga, fgm_eff = {}, {}, {}
    for y, r in rows:
        mn, usg = fnum(r[TV_MIN]), fnum(r[TV_USG])
        efg = fnum(r[efg_col])
        am, aa = fnum(r[col2p]), fnum(r[col2p + 1])
        bm, ba = fnum(r[col3p]), fnum(r[col3p + 1])
        if mn is None or mn < MIN_FLOOR or efg is None:
            continue
        nm, tm = norm(r[TV_NAME]), norm(r[TV_TEAM])
        key = (nm, y)
        # keep higher-minute stint on (name, year)
        if key not in players or mn > players[key]["min"]:
            players[key] = {"team": tm, "min": mn, "usg": usg if usg else 0.0,
                            "efg": efg / 100.0}
        # team actual eFG aggregation (all stints contribute their shots)
        if None not in (am, aa, bm, ba) and (aa + ba) > 0:
            tk = (tm, y)
            fga[tk] = fga.get(tk, 0.0) + (aa + ba)
            fgm_eff[tk] = fgm_eff.get(tk, 0.0) + (am + bm + 0.5 * bm)
    team_efg = {tk: fgm_eff[tk] / fga[tk] for tk in fga if fga[tk] >= 200}  # real team-seasons
    return players, team_efg


def w_of(p):  # signal weight: minutes × usage (matches lib/models.ts invUsg)
    return p["min"] * max(p["usg"], 1.0)


def main():
    rows = load_raw()
    det = detect_columns(rows)
    if not det:
        raise SystemExit("could not detect shot columns")
    mae, efg_col, col2p, col3p = det
    print(f"detected: eFG col={efg_col}  2P triple@{col2p}  3P triple@{col3p}  "
          f"(eFG reproduction MAE={mae:.2f} pts)")

    players, team_efg = build(rows, efg_col, col2p, col3p)
    print(f"player-seasons: {len(players):,}   team-seasons w/ eFG: {len(team_efg):,}")

    # roster per (team, year)
    roster = {}
    for (nm, y), p in players.items():
        roster.setdefault((p["team"], y), []).append((nm, p))

    # per-year league distributions: actual team eFG (μ,σ) and the signal spread σ_sig
    league = {}
    for y in YEARS:
        efgs = [v for (t, yy), v in team_efg.items() if yy == y]
        sigs = []
        for (t, yy), ps in roster.items():
            if yy != y:
                continue
            W = sum(w_of(p) for _, p in ps)
            if W > 0:
                sigs.append(sum(w_of(p) * p["efg"] for _, p in ps) / W)
        if len(efgs) > 5 and len(sigs) > 5:
            league[y] = {"mu": np.mean(efgs), "sd": np.std(efgs),
                         "sd_sig": np.std(sigs)}

    # assemble cross-year samples
    data = []
    for (t, y), ps_next in roster.items():
        if y - 1 not in league or y not in league:
            continue
        if (t, y) not in team_efg or (t, y - 1) not in team_efg:
            continue
        prev = {nm: p for (nm, p) in roster.get((t, y - 1), [])}
        if not prev:
            continue
        # lastSignal: team t's roster in year y-1, their y-1 rates
        ps_last = roster.get((t, y - 1), [])
        Wl = sum(w_of(p) for _, p in ps_last)
        if Wl <= 0:
            continue
        last_sig = sum(w_of(p) * p["efg"] for _, p in ps_last) / Wl
        # projSignal: team t's roster in year y, but using each player's PRIOR (y-1) line.
        # returners have a y-1 line at t; transfers have one elsewhere; freshmen don't → skip.
        proj_terms, ret_w = [], 0.0
        for nm, _ in ps_next:
            prior = players.get((nm, y - 1))
            if prior is None:
                continue  # true freshman / no prior D1 season — excluded, like the app
            w = w_of(prior)
            proj_terms.append((w, prior["efg"]))
            if prior["team"] == t:
                ret_w += w
        Wp = sum(w for w, _ in proj_terms)
        if Wp <= 0:
            continue
        proj_sig = sum(w * e for w, e in proj_terms) / Wp
        cont = ret_w / Wp  # continuity: weight share returning

        Ly, Lp = league[y], league[y - 1]
        z_now = (team_efg[(t, y - 1)] - Lp["mu"]) / Lp["sd"]
        z_next = (team_efg[(t, y)] - Ly["mu"]) / Ly["sd"]
        dsig = (proj_sig - last_sig) / Lp["sd_sig"]
        data.append({"z_now": z_now, "z_next": z_next, "dsig": dsig, "cont": cont})

    n = len(data)
    x = np.array([d["dsig"] for d in data])
    dz = np.array([d["z_next"] - d["z_now"] for d in data])
    c = np.array([d["cont"] for d in data])
    print(f"team-year transitions: {n}   |Δsig| mean={np.mean(np.abs(x)):.3f}   "
          f"continuity mean={np.mean(c):.2f}")

    # FIT 1: dz = λ · dsig   (no intercept — an unchanged roster should not move)
    lam = float(np.sum(x * dz) / np.sum(x * x))
    print(f"\nFIT λ (constant):           λ = {lam:.3f}   (current hand-set = 0.60)")

    # FIT 2: dz = (b0 + b1·continuity) · dsig   (the user's hypothesis)
    X2 = np.column_stack([x, x * c])
    (g0, g1), *_ = np.linalg.lstsq(X2, dz, rcond=None)
    print(f"FIT λ(continuity):          λ(c) = {g0:.3f} + {g1:.3f}·c   "
          f"→ c=0:{g0:.2f}  c=0.5:{g0+g1*0.5:.2f}  c=1:{g0+g1:.2f}")

    # OUT-OF-SAMPLE: predict z_next from z_now + λ·dsig
    idx = np.arange(n)
    test_m = idx % 4 == 0
    xt, dzt, ct = x[~test_m], dz[~test_m], c[~test_m]
    lam_tr = float(np.sum(xt * dzt) / np.sum(xt * xt))
    g_tr, *_ = np.linalg.lstsq(np.column_stack([xt, xt * ct]), dzt, rcond=None)
    te = test_m
    znow_te = np.array([d["z_now"] for d in data])[te]
    znext_te = np.array([d["z_next"] for d in data])[te]
    xte, cte = x[te], c[te]

    def rmse(pred):
        return float(np.sqrt(np.mean((znext_te - pred) ** 2)))

    r_fixed = rmse(znow_te + 0.6 * xte)              # current app
    r_lam = rmse(znow_te + lam_tr * xte)             # fitted constant
    r_cont = rmse(znow_te + (g_tr[0] + g_tr[1] * cte) * xte)  # fitted λ(continuity)
    r_freeze = rmse(znow_te + 0.0 * xte)             # λ=0 (freeze identity)
    r_full = rmse(znow_te + 1.0 * xte)               # λ=1 (trust signal fully)
    print(f"\nOUT-OF-SAMPLE RMSE predicting next-year z (test n={int(te.sum())}):")
    for name, v in [("freeze λ=0", r_freeze), ("current λ=0.6", r_fixed),
                    ("full λ=1", r_full), ("fitted λ const", r_lam),
                    ("fitted λ(continuity)", r_cont)]:
        print(f"  {name:<22} {v:.4f}")

    json.dump({
        "form": "z_proj = z_now + lambda * (projSignal - lastSignal) / sd_signal",
        "factor": "eFG% (only four-factor reconstructable as a true team value from player box files)",
        "lambda": round(lam, 4),
        "lambda_continuity": {"b0": round(float(g0), 4), "b1": round(float(g1), 4),
                              "form": "lambda(c) = b0 + b1 * continuity"},
        "n": n,
        "oos_rmse": {"freeze_0": round(r_freeze, 4), "current_0p6": round(r_fixed, 4),
                     "full_1": round(r_full, 4), "fitted_const": round(r_lam, 4),
                     "fitted_continuity": round(r_cont, 4)},
        "detected_cols": {"efg": efg_col, "twoP": col2p, "threeP": col3p,
                          "efg_reproduction_mae": round(float(mae), 3)},
        "note": "fit on consecutive D1 team-seasons; projSignal uses each returner/transfer's "
                "prior-year line, freshmen excluded (mirrors lib/models.ts). Applied across all "
                "three personnel-driven factors; tempo is carried.",
        "source": "data/recruiting/outcomes/torvik_*.csv (2018-2026)",
    }, open(OUT, "w"), indent=2)
    print(f"\n→ {OUT}")


if __name__ == "__main__":
    main()
