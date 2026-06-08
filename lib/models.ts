import { BIG10_TEAMS, buildRoster, getClass } from "./data";
import { playersForTeam, teamProfile, nameSlug, type PlayerStat } from "./stats";
import { transferValue, playerValue } from "./value";
import agingFit from "../data/fit/aging/aging-fit.json";
import identityFit from "../data/fit/identity/identity-fit.json";

// ── Projected team ratings (offense & defense) ───────────────────────────────
// "How good will this team be NEXT year, on each end?" Start from last year's
// ACTUAL rating (which already captures scheme, synergy, and schedule that box
// scores miss), then move it by the CHANGE in the rotation's per-possession box
// contribution — crediting who returns (their last-year OBPM/DBPM), who transfers
// in (competition-translated), and the recruits — over the SAME normalized rotation
// that powers the league ranking:
//
//   projAdjO = adjO + kO · (avgProjOBPM − avgLastOBPM) − leagueMeanMoveO
//   projAdjD = adjD − kD · (avgProjDBPM − avgLastDBPM) − leagueMeanMoveD   (lower adjD ⇒ better D)
//
// The trailing leagueMeanMove terms RE-CENTER the projection so it is zero-sum across
// the B1G (see recenter() below) — without them the whole league drifts down, because
// departures are priced at face value but arrivals at a regressed prior.
//
// avg*BPM is the minutes-weighted mean player (O/D)BPM. The scale kO/kD — points
// per 100 per unit of roster avg-BPM — is CALIBRATED on the league (regress each
// team's actual rating margin on its roster avg-BPM), not guessed; it comes out
// ≈1.3, and roster avg-BPM only explains ~28% of rating variance, which is exactly
// why we anchor on the actual rating: it keeps the schedule/scheme/synergy signal
// that box scores miss. An unchanged roster has avgProj = avgLast → projected =
// current. Losing a high-OBPM starter drops avgProjOBPM and pulls the offense down;
// reloading through the portal credits the incoming production, so a rebuilt team is
// no longer treated as if it kept nothing (the old replacement-anchored model
// collapsed every team onto a bad O≪D line).
const norm = (n: string) => n.toLowerCase().replace(/[.'']/g, "").trim();

export interface RatingOutlook {
  current: number; // last year's team rating (pts / 100)
  projected: number; // 2026-27 rating after roster turnover (pts / 100)
}

// Calibrate the BPM→rating scale on the league: how many points/100 of rating
// margin one unit of minutes-weighted roster avg-BPM is worth. Memoized; this is
// the multiplier applied to the year-over-year roster-BPM change.
let _ratingScale: { kO: number; kD: number } | null = null;
function ratingScale(): { kO: number; kD: number } {
  if (_ratingScale) return _ratingScale;
  const rows = BIG10_TEAMS.map((t) => {
    const ps = playersForTeam(t);
    const tot = ps.reduce((s, p) => s + p.minPct, 0) || 1;
    return {
      aO: ps.reduce((s, p) => s + (p.minPct / tot) * p.obpm, 0),
      aD: ps.reduce((s, p) => s + (p.minPct / tot) * p.dbpm, 0),
      adjO: teamProfile(t).adjO,
      adjD: teamProfile(t).adjD,
    };
  });
  const meanO = rows.reduce((s, r) => s + r.adjO, 0) / rows.length;
  const meanD = rows.reduce((s, r) => s + r.adjD, 0) / rows.length;
  const kO = rows.reduce((s, r) => s + (r.adjO - meanO) * r.aO, 0) / (rows.reduce((s, r) => s + r.aO * r.aO, 0) || 1);
  const kD = rows.reduce((s, r) => s + (meanD - r.adjD) * r.aD, 0) / (rows.reduce((s, r) => s + r.aD * r.aD, 0) || 1);
  _ratingScale = { kO, kD };
  return _ratingScale;
}

// minutes-weighted mean player O/D BPM over last year's roster and over the
// projected 2026-27 rotation (returners + competition-translated transfers + recruits).
function rotationBpmAverages(team: string): { lastO: number; lastD: number; projO: number; projD: number } {
  const players = playersForTeam(team);
  const roster = buildRoster(team);
  const returningKeys = new Set(roster.returning.map((r) => norm(r.name)));

  // last year: weight each player by his actual minutes share
  const lastTot = players.reduce((s, p) => s + p.minPct, 0) || 1;
  const lastO = players.reduce((s, p) => s + (p.minPct / lastTot) * p.obpm, 0);
  const lastD = players.reduce((s, p) => s + (p.minPct / lastTot) * p.dbpm, 0);

  // projected rotation, weighted exactly like projectTeam (returner last min%,
  // transfer floored at a 20% role, recruit assumed 25), normalized to a share.
  const members: { w: number; obpm: number; dbpm: number }[] = [];
  for (const p of players) {
    if (returningKeys.has(norm(p.name))) members.push({ w: p.minPct, obpm: p.obpm, dbpm: p.dbpm });
  }
  for (const t of loadIncomingWithBpm().filter((p) => p.newTeam === team)) {
    const v = transferValue(t); // OBPM/DBPM translated to Big Ten level
    members.push({ w: Math.max(t.minPct, 20), obpm: v.obpm, dbpm: v.dbpm });
  }
  for (const rc of roster.recruits) {
    const half = recruitBpm(rc.rank) / 2; // recruit prior is a combined BPM; split evenly O/D
    members.push({ w: 25, obpm: half, dbpm: half });
  }
  const projTot = members.reduce((s, m) => s + m.w, 0) || 1;
  const projO = members.reduce((s, m) => s + (m.w / projTot) * m.obpm, 0);
  const projD = members.reduce((s, m) => s + (m.w / projTot) * m.dbpm, 0);
  return { lastO, lastD, projO, projD };
}

// League re-centering. The move above prices DEPARTURES at face value (their real
// B1G box line) but ARRIVALS at a regressed prior — transfers competition-translated
// DOWN, recruits at a modest freshman prior split across O/D — and the minutes model
// hands every newcomer a floor weight (transfer ≥20%, recruit 25). So newcomers fill
// a large share of the rotation at below-average BPM on BOTH ends, and nearly every
// team's projected box production falls. That drifts the WHOLE league down, which is
// an artifact, not a basketball claim — the conference doesn't get systematically
// worse year over year. We cancel that shared drift by subtracting the league-mean
// move from each end, making the projection ZERO-SUM across the B1G: mean projected
// adjO == mean actual adjO, same for adjD. Relative ordering and spacing are
// untouched; only the common drift is removed. Memoized (one pass over the league).
let _recenter: { offMean: number; defMean: number } | null = null;
function recenter(): { offMean: number; defMean: number } {
  if (_recenter) return _recenter;
  const { kO, kD } = ratingScale();
  let offSum = 0;
  let defSum = 0;
  for (const t of BIG10_TEAMS) {
    const a = rotationBpmAverages(t);
    offSum += kO * (a.projO - a.lastO); // offensive-rating move
    defSum += -kD * (a.projD - a.lastD); // defensive-rating (adjD) move
  }
  _recenter = { offMean: offSum / BIG10_TEAMS.length, defMean: defSum / BIG10_TEAMS.length };
  return _recenter;
}

export function projectedOffense(team: string): RatingOutlook {
  const current = teamProfile(team).adjO;
  const a = rotationBpmAverages(team);
  const move = ratingScale().kO * (a.projO - a.lastO) - recenter().offMean;
  return { current, projected: current + move };
}

export function projectedDefense(team: string): RatingOutlook {
  const current = teamProfile(team).adjD;
  const a = rotationBpmAverages(team);
  const move = -ratingScale().kD * (a.projD - a.lastD) - recenter().defMean; // higher DBPM ⇒ lower adjD
  return { current, projected: current + move };
}

// ── Projected offensive identity (four factors), with a league prior ─────────
// The team-level four factors (eFG%, TO%, OR%, tempo) describe last year's
// offense. Project them to 2026-27 from the personnel on the floor — returners
// (own last-year rates) + incoming transfers (old-school rates); recruits are
// excluded (no box scores yet) — but anchored to the LEAGUE DISTRIBUTION so the
// numbers stay realistic.
//
// Everything is done in z-score (standard-deviation) space:
//   • Prior: the 2025-26 B1G actuals for a factor define a mean μ and SD σ.
//   • A team's current standing is z_now = (actual − μ) / σ.
//   • A roster "signal" is a minutes-(and-usage-)weighted average of the matching
//     player rate. The CHANGE in that signal, in units of the league's spread of
//     signals σ_sig, is the move: Δz = (projSignal − lastSignal) / σ_sig.
//   • Projected standing: z_proj = clamp(z_now + Δz, −2.5, +2.5), then mapped back
//     to a real value: projected = μ + z_proj · σ.
//
// Why this beats a raw multiplicative ratio: losing a heavy-minute offensive
// rebounder slides a team DOWN the realistic distribution (toward "worst in the
// B1G," ≈ −2.5σ) instead of off a cliff to an impossible 10% OR rate. An
// unchanged roster has Δz = 0 and stays put, so scheme/continuity is preserved.
// Tempo has no clean per-player analog and is scheme-driven, so it carries.
//
// One more prior: team factors are STICKIER than the raw roster-signal swing
// implies (scheme persists, minutes redistribute, individual rates regress). So
// the standardized change Δz is shrunk by IDENTITY_SIGNAL_WEIGHT before it's
// applied — i.e. the current standing (the prior) keeps partial weight. 1.0 =
// trust the roster signal fully; 0 = ignore it and freeze last year's identity.
//
// FITTED, no longer a hand-set guess. data/fit/identity/fit-identity.py regresses the
// actual year-over-year change in a team's eFG (the one four-factor reconstructable
// as a true team value from player box files) on its standardized roster-signal
// change, over 2,837 consecutive D1 team-seasons. The fitted λ ≈ 0.35 — the old
// 0.6 over-trusted the signal by ~1.7× — and beats it out-of-sample (RMSE 0.907 vs
// 0.926). The same fit shows λ depends on continuity only weakly, and INVERSELY to
// intuition (a barely-changed roster's small signal swing is mostly noise), so a
// single constant is used. eFG-fitted λ is applied to all three personnel factors.
const IDENTITY_Z_CLAMP = 2.5; // projected standing capped at ±2.5σ (realistic range)
const IDENTITY_SIGNAL_WEIGHT = identityFit.lambda; // fitted shrinkage on the roster-signal change (≈0.35)

export interface FactorOutlook {
  current: number;
  projected: number;
  z: number; // projected standing in league SDs (signed; sign follows good = high)
}
export interface OffensiveIdentityOutlook {
  efg: FactorOutlook; // shooting (higher better)
  to: FactorOutlook; // turnovers (lower better)
  oReb: FactorOutlook; // offensive rebounding (higher better)
  tempo: FactorOutlook; // possessions/40 — carried (scheme)
}

type IdRow = { min: number; usg: number; efg: number; orPct: number; toPct: number };

function weightedAvg(rows: { m: number; w: number }[]): number {
  let sw = 0;
  let s = 0;
  for (const { m, w } of rows) {
    if (Number.isFinite(m) && Number.isFinite(w) && w > 0) {
      s += m * w;
      sw += w;
    }
  }
  return sw > 0 ? s / sw : NaN;
}

function mean(xs: number[]): number {
  const v = xs.filter((x) => Number.isFinite(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN;
}
function stdev(xs: number[]): number {
  const v = xs.filter((x) => Number.isFinite(x));
  if (v.length < 2) return NaN;
  const m = mean(v);
  return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length);
}

const invUsg = (r: IdRow) => r.min * Math.max(r.usg, 1); // shooting/TO scale with usage
const invMin = (r: IdRow) => r.min; // rebounding scales with floor time

// raw per-team pieces for one factor: the team actual, plus the weighted roster
// signal over last year's roster and over the projected rotation.
function factorPieces(
  lastPool: IdRow[],
  projPool: IdRow[],
  metric: (r: IdRow) => number,
  weight: (r: IdRow) => number
) {
  return {
    last: weightedAvg(lastPool.map((r) => ({ m: metric(r), w: weight(r) }))),
    proj: weightedAvg(projPool.map((r) => ({ m: metric(r), w: weight(r) }))),
  };
}

function teamIdRows(team: string): { last: IdRow[]; proj: IdRow[] } {
  const players = playersForTeam(team);
  const returningKeys = new Set(buildRoster(team).returning.map((r) => norm(r.name)));
  const incoming = loadIncomingWithBpm().filter((p) => p.newTeam === team);
  const row = (p: { minPct: number; usg: number; efg: number; orPct: number; toPct: number }, min = p.minPct): IdRow => ({
    min,
    usg: p.usg,
    efg: p.efg,
    orPct: p.orPct,
    toPct: p.toPct,
  });
  return {
    last: players.map((p) => row(p)),
    proj: [
      ...players.filter((p) => returningKeys.has(norm(p.name))).map((p) => row(p)),
      ...incoming.map((p) => row(p, Math.max(p.minPct, 20))),
    ],
  };
}

type FactorKey = "efg" | "to" | "oReb";
const FACTOR_DEF: Record<FactorKey, { metric: (r: IdRow) => number; weight: (r: IdRow) => number; goodHigh: boolean }> = {
  efg: { metric: (r) => r.efg, weight: invUsg, goodHigh: true },
  to: { metric: (r) => r.toPct, weight: invUsg, goodHigh: false },
  oReb: { metric: (r) => r.orPct, weight: invMin, goodHigh: true },
};

// Build the whole league's projected identity once: it needs the cross-team
// distributions (the prior) before any single team can be standardized.
let _identityCache: Map<string, OffensiveIdentityOutlook> | null = null;
function buildIdentityModel(): Map<string, OffensiveIdentityOutlook> {
  if (_identityCache) return _identityCache;

  const raw = BIG10_TEAMS.map((team) => {
    const prof = teamProfile(team);
    const rows = teamIdRows(team);
    const pieces: Record<FactorKey, { actual: number; last: number; proj: number }> = {
      efg: { actual: prof.oEfg, ...factorPieces(rows.last, rows.proj, FACTOR_DEF.efg.metric, FACTOR_DEF.efg.weight) },
      to: { actual: prof.oTo, ...factorPieces(rows.last, rows.proj, FACTOR_DEF.to.metric, FACTOR_DEF.to.weight) },
      oReb: { actual: prof.oReb, ...factorPieces(rows.last, rows.proj, FACTOR_DEF.oReb.metric, FACTOR_DEF.oReb.weight) },
    };
    return { team, tempo: prof.tempo, pieces };
  });

  // prior distributions (over the 18 teams) for each factor
  const dist = {} as Record<FactorKey, { muT: number; sdT: number; sdSig: number }>;
  (Object.keys(FACTOR_DEF) as FactorKey[]).forEach((k) => {
    dist[k] = {
      muT: mean(raw.map((r) => r.pieces[k].actual)),
      sdT: stdev(raw.map((r) => r.pieces[k].actual)),
      sdSig: stdev(raw.map((r) => r.pieces[k].last)),
    };
  });
  const tempoMu = mean(raw.map((r) => r.tempo));
  const tempoSd = stdev(raw.map((r) => r.tempo));

  const out = new Map<string, OffensiveIdentityOutlook>();
  for (const { team, tempo, pieces } of raw) {
    const factor = (k: FactorKey): FactorOutlook => {
      const { actual, last, proj } = pieces[k];
      const d = dist[k];
      if (!d.sdT || !d.sdSig || !Number.isFinite(last) || !Number.isFinite(proj)) {
        return { current: actual, projected: actual, z: 0 };
      }
      const zNow = (actual - d.muT) / d.sdT;
      const dz = ((proj - last) / d.sdSig) * IDENTITY_SIGNAL_WEIGHT;
      const zProj = Math.max(-IDENTITY_Z_CLAMP, Math.min(IDENTITY_Z_CLAMP, zNow + dz));
      const projected = d.muT + zProj * d.sdT;
      // orient z so "good" is always positive, for display
      const z = FACTOR_DEF[k].goodHigh ? zProj : -zProj;
      return { current: actual, projected, z };
    };
    const tempoZ = tempoSd ? (tempo - tempoMu) / tempoSd : 0;
    out.set(team, {
      efg: factor("efg"),
      to: factor("to"),
      oReb: factor("oReb"),
      tempo: { current: tempo, projected: tempo, z: tempoZ }, // scheme — carried
    });
  }
  _identityCache = out;
  return out;
}

export function projectedOffensiveIdentity(team: string): OffensiveIdentityOutlook {
  return buildIdentityModel().get(team) ?? {
    efg: { current: NaN, projected: NaN, z: 0 },
    to: { current: NaN, projected: NaN, z: 0 },
    oReb: { current: NaN, projected: NaN, z: 0 },
    tempo: { current: NaN, projected: NaN, z: 0 },
  };
}

// All teams' projected offensive identity — pool for projected-vs-projected percentiles.
export function leagueProjectedIdentity(): { team: string; id: OffensiveIdentityOutlook }[] {
  return BIG10_TEAMS.map((team) => ({ team, id: projectedOffensiveIdentity(team) }));
}

// ─────────────────────────────────────────────────────────────
// SCOUTING CARDS — "how do we defend each guy?"
// ─────────────────────────────────────────────────────────────
// A small, extensible rule set that turns a player's box-score profile into the
// concrete defensive instructions a coach actually gives: how to close out, how
// to play ball screens, whether to box him out, whether he finishes inside, and
// whether to pressure him with the ball. Each rule reads one player and returns a
// short note or null — so an average player simply shows nothing, and adding a new
// instruction later is one more function in the list.
//
// Covers everyone we have a track record on — returning Big Ten players AND
// incoming transfers (their old-school line) — since both have a real shot
// profile. Only incoming freshmen are excluded: no college box score exists yet.
// Every threshold is a plain box-score rate (3P% + volume, interior FG%, OR%,
// Ast%, TO%, usage), so the read is broad and applies to every rotation player.

export type DefenseTipKind = "closeout" | "screen" | "boxout" | "rim" | "playmaker" | "turnover";

export interface DefenseTip {
  kind: DefenseTipKind;
  tone: "green" | "red" | "yellow" | "blue" | "gray";
  label: string; // pill text
  note: string; // short bullet, with the stat behind it
}

export type DefenderRole = "guard" | "wing" | "big";

// Normalized input to the rules, so a returning player and an incoming transfer
// are scouted the same way. `rim` is true rim volume (dunks + close 2s) for
// returners, and the whole 2P line for transfers (no shot-location split exists
// in the transfer feed) — a slightly looser interior-finishing proxy.
export interface ScoutSubject {
  name: string;
  slug: string;
  cls: string;
  height: string;
  minPct: number;
  usg: number;
  orPct: number;
  astPct: number;
  toPct: number;
  threeP: { made: number; att: number };
  threePct: number; // 0-1 or whole percent; normalized on use
  rim: { made: number; att: number }; // guard/wing finishing (dunks + close 2s; 2P for transfers)
  close2: { made: number; att: number }; // big-man interior (close 2s; 2P proxy for transfers)
  value: number; // 0–100 projected value (translated to B1G for transfers)
  obpm: number; // projected OBPM (translated for transfers)
  dbpm: number; // projected DBPM (translated for transfers)
  kind: "returning" | "transfer";
  from?: string; // old team, for transfers
}

export interface DefenderCard {
  name: string;
  slug: string;
  cls: string;
  minPct: number;
  pos: Pos;
  role: DefenderRole;
  value: number;
  obpm: number;
  dbpm: number;
  kind: "returning" | "transfer";
  from?: string;
  tips: DefenseTip[]; // empty => nothing notable, guard him straight
}

// shooting (season 3PA + 3P%, normalized to 0–1)
const SHOOT_VOL = 50; // 3PA needed to trust a shooting read
const NONSHOOTER_VOL = 25; // below this volume he isn't a perimeter threat
const KNOCKDOWN_3P = 0.37; // run him off the line
const BELOWAVG_3P = 0.33; // help off, late closeout
const POOR_3P = 0.3; // leave him open entirely
// other rate gates
const CRASHER_OR = 8; // OR% that earns a box-out note (red at 12)
const LEAKOUT_OR = 2; // OR% below which he doesn't crash — safe to leak out in transition
const RIM_VOL = 40; // interior attempts to trust a guard/wing finishing read
const RIM_PCT = 0.6; // interior FG% that makes a guard/wing a drive threat
const INTERIOR_VOL = 150; // close-2 attempts to trust a big-man finishing read
const INTERIOR_PCT = 0.7; // close-2 FG% that makes a big an interior threat
const PLAYMAKER_AST = 22; // assist rate of a primary creator
const LOOSE_TO = 20; // turnover rate worth pressuring
const HANDLER_USG = 16; // usage that means he actually handles it

const pct01 = (x: number) => (x > 1 ? x / 100 : x); // normalize a percent to 0–1

function roleOf(pos: Pos): DefenderRole {
  if (pos === "PG" || pos === "SG") return "guard";
  if (pos === "SF") return "wing";
  return "big";
}

function threePct01(s: ScoutSubject): number {
  return pct01(s.threePct || (s.threeP.att ? s.threeP.made / s.threeP.att : 0));
}

// Notes are terse fragments — the pill carries the directive, the note the stat.
function closeoutTip(s: ScoutSubject): DefenseTip | null {
  const att = s.threeP.att;
  if (att < NONSHOOTER_VOL)
    return { kind: "closeout", tone: "green", label: "SAG OFF", note: `${att} 3PA — barely shoots it` };
  if (att < SHOOT_VOL) return null; // mid-volume — no confident read, guard him straight
  const pc = threePct01(s);
  if (pc >= KNOCKDOWN_3P)
    return { kind: "closeout", tone: "red", label: "CLOSE OUT", note: `${(pc * 100).toFixed(0)}% on ${att} 3PA` };
  if (pc < POOR_3P)
    return { kind: "closeout", tone: "green", label: "LEAVE OPEN", note: `${(pc * 100).toFixed(0)}% on ${att} 3PA` };
  if (pc < BELOWAVG_3P)
    return { kind: "closeout", tone: "yellow", label: "HELP OFF", note: `${(pc * 100).toFixed(0)}% on ${att} 3PA` };
  return null; // average shooter
}

function screenTip(s: ScoutSubject, role: DefenderRole): DefenseTip | null {
  if (role !== "guard" || s.threeP.att < SHOOT_VOL) return null;
  const pc = threePct01(s);
  if (pc >= KNOCKDOWN_3P)
    return { kind: "screen", tone: "blue", label: "GO OVER", note: `chase over screens` };
  if (pc < POOR_3P)
    return { kind: "screen", tone: "blue", label: "GO UNDER", note: `duck under screens` };
  return null;
}

// Interior threat for bigs who finish at a high clip on real close-2 volume.
function interiorTip(s: ScoutSubject, role: DefenderRole): DefenseTip | null {
  if (role !== "big") return null;
  const att = s.close2.att;
  if (att < INTERIOR_VOL) return null;
  const fg = s.close2.made / att;
  if (fg < INTERIOR_PCT) return null;
  return { kind: "rim", tone: "red", label: "INTERIOR THREAT", note: `${(fg * 100).toFixed(0)}% on ${att} close 2s` };
}

// Drive containment for guards/wings who finish inside.
function rimTip(s: ScoutSubject, role: DefenderRole): DefenseTip | null {
  if (role === "big") return null;
  const att = s.rim.att;
  if (att < RIM_VOL) return null;
  const fg = s.rim.made / att;
  if (fg < RIM_PCT) return null;
  return { kind: "rim", tone: "red", label: "CONTAIN DRIVE", note: `${(fg * 100).toFixed(0)}% inside · ${att} att` };
}

function reboundTip(s: ScoutSubject): DefenseTip | null {
  if (!Number.isFinite(s.orPct)) return null;
  if (s.orPct >= CRASHER_OR)
    return { kind: "boxout", tone: s.orPct >= 12 ? "red" : "yellow", label: "BOX OUT", note: `${s.orPct.toFixed(1)}% OR%` };
  if (s.orPct < LEAKOUT_OR)
    return { kind: "boxout", tone: "green", label: "LEAK OUT", note: `${s.orPct.toFixed(1)}% OR% — won't crash` };
  return null;
}

function playmakerTip(s: ScoutSubject): DefenseTip | null {
  if (!Number.isFinite(s.astPct) || s.astPct < PLAYMAKER_AST || s.usg < HANDLER_USG) return null;
  return { kind: "playmaker", tone: "blue", label: "PICK UP EARLY", note: `${s.astPct.toFixed(0)}% assist rate` };
}

function turnoverTip(s: ScoutSubject): DefenseTip | null {
  if (!Number.isFinite(s.toPct) || s.toPct < LOOSE_TO || s.usg < HANDLER_USG) return null;
  return { kind: "turnover", tone: "green", label: "PRESSURE BALL", note: `${s.toPct.toFixed(0)}% turnover rate` };
}

export function defenderCard(s: ScoutSubject): DefenderCard {
  const pos = posFromHeight(heightInches(s.height));
  const role = roleOf(pos);
  const tips = [
    closeoutTip(s),
    screenTip(s, role),
    interiorTip(s, role),
    rimTip(s, role),
    reboundTip(s),
    playmakerTip(s),
    turnoverTip(s),
  ].filter((t): t is DefenseTip => !!t);
  return {
    name: s.name,
    slug: s.slug,
    cls: s.cls,
    minPct: s.minPct,
    pos,
    role,
    value: s.value,
    obpm: s.obpm,
    dbpm: s.dbpm,
    kind: s.kind,
    from: s.from,
    tips,
  };
}

// returning Big Ten player → scouting subject (true rim split from shot location).
// Value uses his actual B1G line (fromTeam = team, so no competition adjustment).
function subjectFromStat(p: PlayerStat, team: string): ScoutSubject {
  const v = playerValue({ obpm: p.obpm, dbpm: p.dbpm, minPct: p.minPct, fromTeam: team });
  return {
    name: p.name,
    slug: p.slug,
    cls: p.cls,
    height: p.height,
    minPct: p.minPct,
    usg: p.usg,
    orPct: p.orPct,
    astPct: p.astPct,
    toPct: p.toPct,
    threeP: p.threeP,
    threePct: p.threePct,
    rim: { made: p.dunk.made + p.close2.made, att: p.dunk.att + p.close2.att },
    close2: p.close2,
    value: v.value,
    obpm: v.obpm,
    dbpm: v.dbpm,
    kind: "returning",
  };
}

// incoming transfer → scouting subject (old-school line; whole-2P interior proxy).
// Value/OBPM/DBPM are competition-translated to Big Ten level (see lib/value.ts).
function subjectFromTransfer(t: IncomingDetailed): ScoutSubject {
  const v = transferValue(t);
  return {
    name: t.name,
    slug: nameSlug(t.name),
    cls: t.cls,
    height: t.height,
    minPct: t.minPct,
    usg: t.usg,
    orPct: t.orPct,
    astPct: t.astPct,
    toPct: t.toPct,
    threeP: t.threeP,
    threePct: t.threePct,
    rim: t.twoP,
    close2: t.twoP, // no close-2 split in the transfer feed — whole 2P proxy
    value: v.value,
    obpm: v.obpm,
    dbpm: v.dbpm,
    kind: "transfer",
    from: t.oldTeam,
  };
}

// Everyone you'll actually face next year, each with a defensive game plan, sorted
// by minutes: returning rotation (≥ minMin% last year) + incoming transfers (their
// old-school line). Departures and incoming freshmen are excluded.
export function teamScoutCards(team: string, opts: { minMin?: number } = {}): DefenderCard[] {
  const { minMin = 20 } = opts;
  const returningKeys = new Set(buildRoster(team).returning.map((r) => norm(r.name)));
  const returners = playersForTeam(team)
    .filter((p) => returningKeys.has(norm(p.name)) && p.minPct >= minMin)
    .map((p) => subjectFromStat(p, team));
  const transfers = loadIncomingWithBpm()
    .filter((t) => t.newTeam === team)
    .map(subjectFromTransfer);
  return [...returners, ...transfers]
    .sort((a, b) => (b.value || 0) - (a.value || 0))
    .map(defenderCard);
}

// ─────────────────────────────────────────────────────────────
// MODEL 2 — Projected 2026-27 team rating
// ─────────────────────────────────────────────────────────────
// Build a roster's projected strength from the production it actually keeps and
// adds. Each player contributes BPM weighted by projected minutes share; the
// minutes freed up by departures are redistributed to returners and additions.
//
//   teamScore = Σ (minuteShare_i × BPM_i)   over the projected rotation
//
// Returners carry last year's BPM. Incoming transfers carry their BPM from the
// old school. Recruits get a freshman-impact prior (Model 3). The result is a
// single comparable number that ranks the league's offseason winners & losers.

export type Pos = "PG" | "SG" | "SF" | "PF" | "C";

export interface ProjectedPlayer {
  name: string;
  bpm: number;
  minShare: number; // 0-1 projected
  kind: "returning" | "transfer" | "recruit";
  pos: Pos;
  detail?: string;
}

// Recover a height in inches from a clean cell ("6-7") or one mangled by Excel's
// date auto-format ("7-Jun" = 6'7", "11-May" = 5'11", "Jun-00" = 6'0"), where the
// month encodes the feet (May=5, Jun=6, Jul=7) and the day encodes the inches.
const MONTH_FT: Record<string, number> = { may: 5, jun: 6, jul: 7 };
function heightInches(raw: string | undefined): number {
  const s = (raw ?? "").trim().toLowerCase();
  if (!s) return NaN;
  const clean = s.match(/^(\d+)\s*-\s*(\d+)$/);
  if (clean) return parseInt(clean[1], 10) * 12 + parseInt(clean[2], 10);
  for (const [m, ft] of Object.entries(MONTH_FT)) {
    if (s.includes(m)) {
      const inch = parseInt(s.replace(m, "").match(/\d+/)?.[0] ?? "0", 10);
      return ft * 12 + inch;
    }
  }
  return NaN;
}

// Display a height as plain feet-inches ("6-1"), repairing any Excel-mangled cell
// ("1-Jun" → "6-1") via heightInches. Falls back to "—" when unparseable/empty.
export function formatHeight(raw: string | undefined): string {
  const inch = heightInches(raw);
  if (!Number.isFinite(inch)) return (raw ?? "").trim() || "—";
  return `${Math.floor(inch / 12)}-${inch % 12}`;
}

// Bucket into a 5-spot depth chart. Prefer a recruiting-service label
// (PG/SG/CG/SF/PF/C) when we have one; otherwise fall back to height:
//   PG ≤ 6'3" · SG 6'4"–6'6" · SF 6'7"–6'8" · PF 6'9"–6'10" · C ≥ 6'11".
function posFromHeight(inches: number): Pos {
  if (!Number.isFinite(inches)) return "SF";
  if (inches <= 75) return "PG"; // 6'3" and under
  if (inches <= 78) return "SG"; // 6'4"–6'6"
  if (inches <= 80) return "SF"; // 6'7"–6'8"
  if (inches <= 82) return "PF"; // 6'9"–6'10"
  return "C"; // 6'11" and up
}
function posFromLabel(label: string | undefined): Pos | null {
  const s = (label ?? "").trim().toUpperCase();
  if (!s) return null;
  if (s === "PG") return "PG";
  if (s === "SG" || s === "CG") return "SG"; // combo guard → off-guard
  if (s === "SF") return "SF";
  if (s === "PF") return "PF";
  if (s === "C") return "C";
  // looser fallbacks for any stray formatting
  if (s.includes("PG")) return "PG";
  if (s.includes("SG") || s.includes("CG")) return "SG";
  if (s.includes("SF")) return "SF";
  if (s.includes("PF")) return "PF";
  if (s.includes("C")) return "C";
  if (s.includes("G")) return "SG";
  if (s.includes("F")) return "SF";
  return null;
}

export interface TeamProjection {
  team: string;
  teamSlug: string;
  rotation: ProjectedPlayer[];
  projScore: number; // minutes-weighted BPM
  returningScore: number; // contribution from returners only
  addedScore: number; // transfers + recruits
  lostBpmMinutes: number; // production walking out the door
  rank?: number;
}

// match a current-roster player to their advanced stat line
function statFor(name: string, team: string, players: PlayerStat[]): PlayerStat | undefined {
  const key = name.toLowerCase().replace(/[.'']/g, "").trim();
  return players.find(
    (p) => p.team === team && p.name.toLowerCase().replace(/[.'']/g, "").trim() === key
  );
}

export function projectTeam(team: string): TeamProjection {
  const roster = buildRoster(team);
  const players = playersForTeam(team);

  // returners: last-year minutes & BPM, normalized into next year's rotation
  const returners = roster.returning
    .map((r) => {
      const s = statFor(r.name, team, players);
      return s
        ? {
            name: r.name,
            // age the returner forward a season (development + mean-reversion) instead of
            // freezing last year's number; classLabel is the last token of "#23 So" → "So".
            bpm: agedBpm(s.bpm, s.numClass.split(/\s+/).pop() ?? ""),
            lastMin: s.minPct,
            pos: posFromHeight(heightInches(s.height)),
          }
        : null;
    })
    .filter((x): x is { name: string; bpm: number; lastMin: number; pos: Pos } => !!x);

  // incoming transfers carry BPM from their old school (it lives in
  // incomingPlayers.csv — pull via name match in the incoming list)
  const incoming = loadIncomingWithBpm().filter((p) => p.newTeam === team);

  // recruits via the recruit-rank prior (247 composite rank → BPM)
  const recruits = roster.recruits.map((rc) => ({
    name: rc.name,
    bpm: recruitBpm(rc.rank),
    detail: Number.isFinite(rc.rank) ? `#${rc.rank} recruit` : "unranked recruit",
    pos: posFromLabel(rc.pos) ?? posFromHeight(heightInches(rc.height)),
  }));

  // ---- minutes allocation ----
  // Total available minutes share = 1.0 (the whole rotation). Returners anchor on
  // last year's minutes; new pieces fill the gap left by departures, scaled by
  // their expected role (transfers by old minutes, recruits by recruit rank).
  const returnerWeight = returners.reduce((s, r) => s + r.lastMin, 0);
  const incomingWeight = incoming.reduce((s, p) => s + Math.max(p.minPct, 20), 0);
  const recruitWeight = recruits.reduce((s, r) => s + 25, 0); // assume meaningful role

  const totalWeight = returnerWeight + incomingWeight + recruitWeight || 1;

  const rotation: ProjectedPlayer[] = [
    ...returners.map((r) => ({
      name: r.name,
      bpm: r.bpm,
      minShare: r.lastMin / totalWeight,
      kind: "returning" as const,
      pos: r.pos,
    })),
    ...incoming.map((p) => ({
      name: p.name,
      // competition-translated to Big Ten level, not raw old-school BPM (see lib/value.ts)
      bpm: transferValue(p).bpm,
      minShare: Math.max(p.minPct, 20) / totalWeight,
      kind: "transfer" as const,
      pos: posFromHeight(heightInches(p.height)),
      detail: `← ${p.oldTeam}`,
    })),
    ...recruits.map((r) => ({
      name: r.name,
      bpm: r.bpm,
      minShare: 25 / totalWeight,
      kind: "recruit" as const,
      pos: r.pos,
      detail: r.detail,
    })),
  ].sort((a, b) => b.minShare * b.bpm - a.minShare * a.bpm);

  const score = (arr: ProjectedPlayer[]) =>
    arr.reduce((s, p) => s + p.minShare * p.bpm, 0);

  const returningScore = score(rotation.filter((p) => p.kind === "returning"));
  const addedScore = score(rotation.filter((p) => p.kind !== "returning"));

  // production lost: graduated + transferred-out, weighted by old minutes × BPM
  const lostBpmMinutes = [...roster.graduated, ...roster.transferredOut.map((o) => ({ name: o.name }))]
    .map((g) => statFor(g.name, team, players))
    .filter((s): s is PlayerStat => !!s)
    .reduce((s, p) => s + (p.minPct / 100) * p.bpm, 0);

  return {
    team,
    teamSlug: toSlugSafe(team),
    rotation,
    projScore: returningScore + addedScore,
    returningScore,
    addedScore,
    lostBpmMinutes,
  };
}

function toSlugSafe(team: string): string {
  return team.toLowerCase().replace(/\./g, "").replace(/\s+/g, "-");
}

export function projectLeague(): TeamProjection[] {
  const ps = BIG10_TEAMS.map((t) => projectTeam(t)).sort((a, b) => b.projScore - a.projScore);
  ps.forEach((p, i) => (p.rank = i + 1));
  return ps;
}

// ─────────────────────────────────────────────────────────────
// MODEL 3 — Recruit prior (recruiting rank -> expected freshman BPM)
// ─────────────────────────────────────────────────────────────
// FITTED, not hand-tuned. We pair every RSCI top-100 recruit from 2017–2025 with
// their actual BartTorvik freshman box score (~840 players) and regress freshman
// BPM on national rank. Rank explains ~60% of the variance in EXPECTED freshman
// BPM (individual outcomes are far noisier — a single recruit can bust or pop).
//
//     BPM(rank) = REC_A + REC_B * ln(rank)        (REC_B < 0)
//
// Log-linear because it both fits the top-100 and keeps DECLINING past it, so a
// #250 isn't credited like a #100. No-shows (recruits who never logged a D1
// freshman season — pro/overseas path or never played) were excluded, so this is
// the expected output of a recruit who enrolls and plays. The RSCI consensus rank
// the fit was built on tracks the 247Sports composite rank we apply it to closely.
// Pipeline & coefficients: data/recruiting/{gather,join,fit}-*.py + freshman-fit.json.
const REC_A = 8.236; // intercept: fitted BPM at rank 1 (ln 1 = 0)
const REC_B = -1.696; // slope per natural-log unit of rank
const REC_UNRANKED_RANK = 400; // effective rank for an unranked commit (below the ranked pool)

export function recruitBpm(rank: number): number {
  const r = Number.isFinite(rank) && rank > 0 ? rank : REC_UNRANKED_RANK;
  return +(REC_A + REC_B * Math.log(r)).toFixed(2);
}

// Returner aging — project a returning player's next-season BPM from last year's.
// Fitted on 10.6k same-school consecutive D1 seasons (data/fit/aging/fit-aging.py):
//   BPM_next = α(class) + β · BPM_this
// α is the development bump (biggest Fr→So, tapering), β ≈ 0.77 is mean-reversion
// (extreme seasons regress). Out-of-sample ~8% better than carrying BPM forward flat.
// classLabel is the player's CURRENT class ("Fr"/"So"/"Jr"); Sr (5th yr) / unknown
// fall back to the smallest (Jr→Sr) bump.
export function agedBpm(bpm: number, classLabel: string): number {
  if (!Number.isFinite(bpm)) return bpm;
  const alpha = agingFit.alpha as Record<string, number>;
  const dev = alpha[classLabel] ?? alpha.Jr;
  return +(dev + agingFit.beta * bpm).toFixed(2);
}

// ─────────────────────────────────────────────────────────────
// Incoming transfers WITH advanced stats (BPM etc. from incomingPlayers.csv)
// ─────────────────────────────────────────────────────────────
import fs from "fs";
import path from "path";
import Papa from "papaparse";

const DATA_DIR = path.join(process.cwd(), "data");

export interface IncomingDetailed {
  name: string;
  newTeam: string;
  oldTeam: string;
  height: string;
  minPct: number;
  bpm: number;
  obpm: number;
  dbpm: number;
  usg: number;
  ts: number;
  prpg: number;
  efg: number; // eFG% at old school
  orPct: number; // offensive-rebound rate
  drPct: number; // defensive-rebound rate
  astPct: number; // assist rate
  toPct: number; // turnover rate
  blkPct: number; // block rate
  stlPct: number; // steal rate
  ftr: number; // free-throw rate (FTA/FGA)
  twoP: { made: number; att: number }; // 2P make/attempt at old school
  threeP: { made: number; att: number }; // 3P make/attempt at old school
  threePct: number; // 3P% at old school (0-1)
  cls: string; // class at old school ("Jr", "Sr", …)
}

function normTeam(t: string): string {
  return t
    .replace(/\bOhio St\.?\b/i, "Ohio St")
    .replace(/\bMichigan St\.?\b/i, "Michigan St")
    .replace(/\bPenn St\.?\b/i, "Penn St")
    .replace(/\./g, "")
    .trim();
}

let _incCache: IncomingDetailed[] | null = null;
export function loadIncomingWithBpm(): IncomingDetailed[] {
  if (_incCache) return _incCache;
  // header: Rk,class,height,player,newTeam,oldTeam,Min%,PRPG!,BPM,OBPM,DBPM,ORtg,Usg,eFG,TS,...
  const raw = fs
    .readFileSync(path.join(DATA_DIR, "transfers", "incomingPlayers.csv"), "utf-8")
    .replace(/^﻿/, "");
  const { data } = Papa.parse<string[]>(raw, { header: false, skipEmptyLines: true });
  const n = (v: string) => {
    const x = parseFloat(String(v ?? "").replace(/[^0-9.\-]/g, ""));
    return Number.isFinite(x) ? x : NaN;
  };
  // parse a "made-attempt" cell like "71-171"
  const split = (v: string): { made: number; att: number } => {
    const m = String(v ?? "").match(/(\d+)\s*-\s*(\d+)/);
    return m ? { made: +m[1], att: +m[2] } : { made: 0, att: 0 };
  };
  // cols: …,Min%(6),PRPG!(7),BPM(8),OBPM(9),DBPM(10),ORtg(11),Usg(12),eFG(13),
  //       TS(14),OR(15),DR(16),Ast(17),TO(18),Blk(19),Stl(20),FTR(21),
  //       2PA(22),2PP(23),3per100(24),3PA(25),3PP(26)
  _incCache = data.slice(1).map((row) => ({
    name: (row[3] ?? "").trim(),
    newTeam: normTeam(row[4] ?? ""),
    oldTeam: (row[5] ?? "").trim(),
    height: (row[2] ?? "").trim(),
    cls: (row[1] ?? "").trim(),
    minPct: n(row[6]),
    prpg: n(row[7]),
    bpm: n(row[8]),
    obpm: n(row[9]),
    dbpm: n(row[10]),
    usg: n(row[12]),
    efg: n(row[13]),
    ts: n(row[14]),
    orPct: n(row[15]),
    drPct: n(row[16]),
    astPct: n(row[17]),
    toPct: n(row[18]),
    blkPct: n(row[19]),
    stlPct: n(row[20]),
    ftr: n(row[21]),
    twoP: split(row[22]),
    threeP: split(row[25]),
    threePct: n(row[26]), // 0-1 at old school
  }));
  return _incCache;
}

// re-export for convenience
export { getClass };
