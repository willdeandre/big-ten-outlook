"""
fit-freshman.py — fit recruiting rank → expected freshman BPM on the joined dataset.

Replaces the hand-tuned Model 3 recruit prior (lib/models.ts recruitBpm + the
RECRUIT_VALUE_ANCHORS placeholder in lib/value.ts) with a curve fit to ~840 real
freshman seasons (RSCI top-100 recruits, classes 2017–2025, joined to their actual
BartTorvik freshman box scores).

PRIMARY FORM — log-linear (matches the codebase's existing log-rank convention,
and crucially extrapolates DOWNWARD past rank 100 instead of flooring):

    BPM(rank) = a + b * ln(rank)            (b < 0)

We also fit the old 3-parameter exponential for comparison; it tracks the top-100
just as well (R²≈0.61 vs 0.60) but asymptotes to a positive floor, so a #250 would
score the same as a #100 — wrong for a top-350 application. Log-linear is chosen.

No-shows (recruits with no matched D1 freshman season — pro/overseas path or never
played) are TREATED AS DATA ERRORS AND IGNORED, per the user's call: the fit uses
only players with a real freshman line, so it estimates the expected production of a
recruit who enrolls and plays. BPM is winsorized to [-15, 20] so tiny-sample blowups
(the raw min was -41.8) don't drag the fit.

Output: data/recruiting/freshman-fit.json  (consumed by lib/models.ts & lib/value.ts)
"""

import csv
import json
import os

import numpy as np
from scipy.optimize import curve_fit

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "recruit-outcomes.csv")
OUT = os.path.join(HERE, "freshman-fit.json")

BPM_CLIP = (-15.0, 20.0)


def expo(rank, floor, ceil, decay):
    return floor + (ceil - floor) * np.exp(-(rank - 1.0) / decay)


def load():
    rank, bpm, mins = [], [], []
    for r in csv.DictReader(open(SRC)):
        if r["outcome_class"] != "freshman":
            continue  # ignore no-shows
        try:
            b = float(r["bpm"])
        except ValueError:
            continue
        rank.append(int(r["rsci"]))
        bpm.append(min(max(b, BPM_CLIP[0]), BPM_CLIP[1]))
        try:
            mins.append(float(r["min_pct"]))
        except ValueError:
            mins.append(0.0)
    return np.array(rank, float), np.array(bpm, float), np.array(mins, float)


def cond_mean_r2(rank, bpm, pred_fn):
    """R² of a curve against the per-rank MEAN BPM — how well rank predicts the
    EXPECTED outcome (all a prior claims to), free of irreducible per-player noise."""
    ranks = np.unique(rank)
    means = np.array([bpm[rank == k].mean() for k in ranks])
    counts = np.array([int((rank == k).sum()) for k in ranks], float)
    pred = pred_fn(ranks)
    grand = np.average(means, weights=counts)
    ss_res = float(np.sum(counts * (means - pred) ** 2))
    ss_tot = float(np.sum(counts * (means - grand) ** 2))
    return 1 - ss_res / ss_tot


def main():
    rank, bpm, _mins = load()

    # ── primary: log-linear via least squares ───────────────────────────────────
    A = np.vstack([np.ones_like(rank), np.log(rank)]).T
    (a, b), *_ = np.linalg.lstsq(A, bpm, rcond=None)
    loglin = lambda r: a + b * np.log(r)
    r2_pt = 1 - np.sum((bpm - loglin(rank)) ** 2) / np.sum((bpm - bpm.mean()) ** 2)
    r2_cm = cond_mean_r2(rank, bpm, loglin)

    # ── comparison: 3-parameter exponential ─────────────────────────────────────
    (ef, ec, ed), _ = curve_fit(expo, rank, bpm, p0=[0.5, 7, 25],
                                bounds=([-5, 0, 1], [5, 20, 200]), maxfev=20000)
    exp_cm = cond_mean_r2(rank, bpm, lambda r: expo(r, ef, ec, ed))

    out = {
        "model": "loglinear",
        "form": "a + b * ln(rank)",
        "a": round(float(a), 4),
        "b": round(float(b), 4),
        "n": int(len(rank)),
        "r2_pointwise": round(float(r2_pt), 4),
        "r2_conditional_mean": round(float(r2_cm), 4),
        "bpm_clip": list(BPM_CLIP),
        "unranked_rank": 400,  # effective rank used for unranked commits
        "exponential_alt": {
            "form": "floor + (ceil - floor) * exp(-(rank - 1) / decay)",
            "floor": round(float(ef), 4), "ceil": round(float(ec), 4),
            "decay": round(float(ed), 4), "r2_conditional_mean": round(float(exp_cm), 4),
        },
        "source": "data/recruiting/recruit-outcomes.csv (RSCI top-100, classes 2017-2025, no-shows excluded)",
    }
    json.dump(out, open(OUT, "w"), indent=2)

    print(f"n = {len(rank)} freshman seasons")
    print(f"LOG-LINEAR (primary): BPM = {a:.3f} + ({b:.3f})*ln(rank)")
    print(f"  R² pointwise={r2_pt:.3f}   R² conditional-mean={r2_cm:.3f}")
    print(f"EXPONENTIAL (alt):    floor={ef:.2f} ceil={ec:.2f} decay={ed:.1f}  R² cm={exp_cm:.3f}")

    print(f"\n{'rank':>8} {'n':>4} {'meanBPM':>8} {'fit':>7}")
    for lo, hi in [(1, 3), (4, 10), (11, 20), (21, 35), (36, 50), (51, 70), (71, 100)]:
        m = (rank >= lo) & (rank <= hi)
        print(f"{lo:>3}-{hi:<4} {int(m.sum()):>4} {bpm[m].mean():>8.2f} {loglin((lo + hi) / 2):>7.2f}")

    print(f"\n{'rank':>6} {'fitBPM':>7}  (curve, incl. extrapolation past 100)")
    for rr in [1, 5, 10, 25, 50, 75, 100, 150, 250, 350]:
        print(f"{rr:>6} {loglin(rr):>+7.2f}")
    print(f"unranked (rank {out['unranked_rank']}): {loglin(out['unranked_rank']):+.2f}")
    print(f"\n→ {OUT}")


if __name__ == "__main__":
    main()
