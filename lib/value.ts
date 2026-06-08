import fs from "fs";
import path from "path";
import Papa from "papaparse";
import { loadAllPlayers } from "./stats";
import { BIG10_TEAMS } from "./data";
import { recruitBpm, type IncomingDetailed } from "./models";
import type { Recruit } from "./data";

// ─────────────────────────────────────────────────────────────
// PLAYER VALUE — one 0–100 scale for every prospect
// ─────────────────────────────────────────────────────────────
// A single comparable rating across player types, each reached by its own
// methodology but mapped onto the same scale:
//   • players (returning / transfer in / transfer out): box-score OBPM+DBPM,
//     competition-translated by old-team quality, blended with Min% (role/trust);
//   • recruits: the RSCI freshman-impact prior (Model 3).
//
// Mapping: standardize against the B1G rotation distribution, blend BPM-quality
// with Min%-role, and squash through a normal CDF into 1–100 (50 ≈ a median B1G
// rotation player, ~99 ≈ a star, ~1 ≈ a deep-bench arrow).
//
// Inputs the player model uses: OBPM, DBPM, Min%, and old-team quality.
// ─────────────────────────────────────────────────────────────

// translation: how much of the team-level efficiency gap (pts/100) lands on one
// player's box production when the level of competition changes.
//
// 0.10 — EMPIRICALLY RECALIBRATED. We fit this on 3,767 real D1→D1 transfers
// (data/fit/translation/fit-translation.py): for each, regress the change in box
// production on the change in opponent quality, controlling for development, role,
// and mean-reversion. Two findings: (1) the old hand guesses (0.53, then 0.40)
// OVERCORRECT by ~4× — out-of-sample they predict transfer BPM *worse than no
// adjustment at all*; (2) the raw fitted coefficient is ~0 (slightly negative),
// because selection dominates — players who move UP to tougher leagues are the
// ascending ones and tend to hold their production. A literal negative k would
// inflate weak-league transfers (backwards for a GM tool), so we keep the
// conceptually-correct direction at a humble magnitude: a small discount, not a
// near-zero fitted value and not the old punitive one. See translation-fit.json.
const TRANSLATE_COEF = 0.1;
// composite weighting of the 1–100 value: mostly on-court quality, partly role.
const VALUE_W_BPM = 0.7;
const VALUE_W_MIN = 0.3;

export interface ValueResult {
  value: number; // 1–100
  obpm: number; // projected (B1G-translated) offensive BPM
  dbpm: number; // projected defensive BPM
  bpm: number; // obpm + dbpm
  translated: boolean; // was a competition adjustment applied?
}

// ── team strength from BartTorvik T-Rank (data/trank_2026.csv) ───────────────
interface TeamStrength {
  oppOE: number; // avg offensive efficiency of opponents faced
  oppDE: number; // avg defensive efficiency of opponents faced
  conf: string;
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\bst\.?\b/g, "st")
    .replace(/\bsaint\b/g, "st")
    .replace(/[.'']/g, "")
    .replace(/\s+/g, " ")
    .trim();

interface StrengthModel {
  byTeam: Map<string, TeamStrength>;
  b1gOppOE: number; // the offenses a typical B1G schedule presents
  b1gOppDE: number; // the defenses a typical B1G schedule presents
}

let _strength: StrengthModel | null = null;
function strengthModel(): StrengthModel {
  if (_strength) return _strength;
  const byTeam = new Map<string, TeamStrength>();
  let b1gOppOE = 110;
  let b1gOppDE = 100;
  try {
    const raw = fs
      .readFileSync(path.join(process.cwd(), "data", "trank_2026.csv"), "utf-8")
      .replace(/^﻿/, "");
    const { data } = Papa.parse<Record<string, string>>(raw, { header: true, skipEmptyLines: true });
    const num = (v: string | undefined) => {
      const x = parseFloat(String(v ?? ""));
      return Number.isFinite(x) ? x : NaN;
    };
    const b1gOE: number[] = [];
    const b1gDE: number[] = [];
    for (const r of data) {
      const team = (r["team"] ?? "").trim();
      if (!team) continue;
      const oppOE = num(r["Opp OE"]);
      const oppDE = num(r["Opp DE"]);
      const conf = (r["conf"] ?? "").trim();
      byTeam.set(norm(team), { oppOE, oppDE, conf });
      if (conf === "B10") {
        if (Number.isFinite(oppOE)) b1gOE.push(oppOE);
        if (Number.isFinite(oppDE)) b1gDE.push(oppDE);
      }
    }
    if (b1gOE.length) b1gOppOE = b1gOE.reduce((a, b) => a + b, 0) / b1gOE.length;
    if (b1gDE.length) b1gOppDE = b1gDE.reduce((a, b) => a + b, 0) / b1gDE.length;
  } catch {
    // no T-Rank file → no competition adjustment (gaps resolve to 0)
  }
  _strength = { byTeam, b1gOppOE, b1gOppDE };
  return _strength;
}

// ── B1G rotation distribution (the 1–100 reference) ──────────────────────────
interface RefDist {
  muBpm: number;
  sdBpm: number;
  muMin: number;
  sdMin: number;
}
let _ref: RefDist | null = null;
function refDist(): RefDist {
  if (_ref) return _ref;
  const pool = loadAllPlayers().filter((p) => p.minPct >= 10);
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / (xs.length || 1);
  const sd = (xs: number[], m: number) =>
    Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length || 1)) || 1;
  const bpm = pool.map((p) => p.bpm);
  const min = pool.map((p) => p.minPct);
  const muBpm = mean(bpm);
  const muMin = mean(min);
  _ref = { muBpm, sdBpm: sd(bpm, muBpm), muMin, sdMin: sd(min, muMin) };
  return _ref;
}

// normal CDF via an erf approximation (Abramowitz & Stegun 7.1.26)
function erf(x: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-x * x);
  return x >= 0 ? y : -y;
}
const normalCdf = (z: number) => 0.5 * (1 + erf(z / Math.SQRT2));

const isB1G = (team: string) => BIG10_TEAMS.some((t) => norm(t) === norm(team));

// Competition-translate a player's OBPM/DBPM from their old school into the B1G.
// OBPM was earned vs the DEFENSES the old team faced; DBPM vs the OFFENSES faced.
function translate(obpm: number, dbpm: number, fromTeam?: string): { o: number; d: number; translated: boolean } {
  if (!fromTeam || isB1G(fromTeam)) return { o: obpm, d: dbpm, translated: false };
  const m = strengthModel();
  const s = m.byTeam.get(norm(fromTeam));
  if (!s || !Number.isFinite(s.oppDE) || !Number.isFinite(s.oppOE)) {
    return { o: obpm, d: dbpm, translated: false }; // unknown school → no adjustment
  }
  // weaker defenses faced (higher Opp DE) inflate OBPM → discount toward B1G level
  const o = obpm - TRANSLATE_COEF * (s.oppDE - m.b1gOppDE);
  // weaker offenses faced (lower Opp OE) inflate DBPM → discount toward B1G level
  const d = dbpm - TRANSLATE_COEF * (m.b1gOppOE - s.oppOE);
  return { o, d, translated: true };
}

// Map a projected BPM (+ optional Min%) to the 1–100 value.
function bpmToValue(bpm: number, minPct?: number): number {
  const r = refDist();
  const zBpm = (bpm - r.muBpm) / r.sdBpm;
  // recruits have no Min% — treat role as league-neutral (z = 0)
  const zMin = Number.isFinite(minPct as number) ? ((minPct as number) - r.muMin) / r.sdMin : 0;
  const wMin = Number.isFinite(minPct as number) ? VALUE_W_MIN : 0;
  const wBpm = wMin ? VALUE_W_BPM : 1; // no Min% → quality carries the whole weight
  const z = wBpm * zBpm + wMin * zMin;
  return Math.round(1 + 99 * normalCdf(z));
}

// ── public API ───────────────────────────────────────────────────────────────

// Any player with a box-score line. fromTeam drives the competition translation
// (a B1G or unknown team applies no adjustment).
export function playerValue(input: {
  obpm: number;
  dbpm: number;
  minPct: number;
  fromTeam?: string;
}): ValueResult {
  const t = translate(input.obpm, input.dbpm, input.fromTeam);
  const bpm = t.o + t.d;
  return { value: bpmToValue(bpm, input.minPct), obpm: t.o, dbpm: t.d, bpm, translated: t.translated };
}

// Incoming transfer: translate from the old school.
export function transferValue(d: IncomingDetailed): ValueResult {
  return playerValue({ obpm: d.obpm, dbpm: d.dbpm, minPct: d.minPct, fromTeam: d.oldTeam });
}

// Recruit value: the fitted recruit prior (Model 3 — recruiting rank → expected
// freshman BPM) routed through the SAME bpmToValue mapping every other prospect
// uses, so a recruit lands on the one 0–100 scale alongside returners & transfers.
// Recruits have no Min%, so role is treated as league-neutral. With the fitted
// curve this yields ≈ #1→91, #10→63, #50→35, #100→25, declining past the ranked
// pool. See lib/models.ts recruitBpm + data/recruiting/freshman-fit.json.
export function recruitValueFromRank(rank: number): number {
  return bpmToValue(recruitBpm(rank));
}

export function recruitValue(rc: Recruit): ValueResult {
  const bpm = recruitBpm(rc.rank);
  return { value: bpmToValue(bpm), obpm: NaN, dbpm: NaN, bpm, translated: false };
}
