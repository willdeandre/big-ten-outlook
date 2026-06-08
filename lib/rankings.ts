import { BIG10_TEAMS, buildRoster, getClass, ageUpClass, loadRecruits, toSlug } from "./data";
import { loadIncomingWithBpm } from "./models";
import { playersForTeam, type PlayerStat } from "./stats";
import { playerValue, transferValue, recruitValue } from "./value";

// ─────────────────────────────────────────────────────────────
// Offseason class rankings — recruiting, transfer, and composite
// ─────────────────────────────────────────────────────────────
// A class is scored from its incoming players' 0–100 values (see lib/value.ts)
// with DIMINISHING RETURNS: sort values high→low and discount each successive
// add. That rewards both a star and real depth, while a sixth commit barely
// moves the needle — the way recruiting-class rankings actually behave.
//
//   score = Σ  value_i · decay^(i-1)     (values sorted descending)

const CLASS_DECAY = 0.9;

function classScore(values: number[]): number {
  return [...values]
    .sort((a, b) => b - a)
    .reduce((s, v, i) => s + v * Math.pow(CLASS_DECAY, i), 0);
}

const key = (s: string) => s.toLowerCase().replace(/[.'']/g, "").trim();

export type ClassKind = "recruits" | "transfers" | "composite";

export interface ClassMember {
  name: string;
  value: number;
  detail: string; // "#17" for recruits · "from Gonzaga" for transfers · "→ Duke"/"senior" for departures · class year for returners
  kind: "recruit" | "transfer" | "grad" | "returning";
}

export interface TeamClass {
  team: string;
  teamSlug: string;
  rank: number;
  score: number;
  members: ClassMember[];
}

function recruitMembers(team: string): ClassMember[] {
  return loadRecruits()
    .filter((r) => key(r.college) === key(team))
    .map((r) => ({
      name: r.name,
      value: recruitValue(r).value,
      detail: Number.isFinite(r.rank) ? `#${r.rank}` : "NR",
      kind: "recruit" as const,
    }));
}

function transferMembers(team: string): ClassMember[] {
  return loadIncomingWithBpm()
    .filter((p) => key(p.newTeam) === key(team))
    .map((p) => ({
      name: p.name,
      value: transferValue(p).value,
      detail: `from ${p.oldTeam}`,
      kind: "transfer" as const,
    }));
}

function membersFor(team: string, kind: ClassKind): ClassMember[] {
  const m =
    kind === "recruits"
      ? recruitMembers(team)
      : kind === "transfers"
      ? transferMembers(team)
      : [...transferMembers(team), ...recruitMembers(team)];
  return m.sort((a, b) => b.value - a.value);
}

// match a player by name to their B1G stat line
function statFor(name: string, players: PlayerStat[]): PlayerStat | undefined {
  const k = key(name);
  return players.find((p) => key(p.name) === k);
}

// Below this share of minutes a player's BPM is small-sample noise, so the 0–100
// value misreads (a garbage-time hot streak can look like a star). It's also the
// floor the value scale is calibrated on (see refDist in lib/value.ts), so we
// drop these players rather than value them off an unreliable line.
const OUT_MIN_PCT = 10;

// Returning players: everyone on this year's roster who isn't graduating,
// transferring out, or NBA-draft-bound. Each is valued from their actual B1G
// box line (same 0–100 scale as departures — they already played here). Players
// under OUT_MIN_PCT minutes are dropped (too few minutes to value reliably).
function returningMembers(team: string): ClassMember[] {
  const roster = buildRoster(team);
  const players = playersForTeam(team);
  return roster.returning
    .map((p): ClassMember | null => {
      const s = statFor(p.name, players);
      if (!s || s.minPct < OUT_MIN_PCT) return null;
      const v = playerValue({ obpm: s.obpm, dbpm: s.dbpm, minPct: s.minPct, fromTeam: team });
      return { name: p.name, value: v.value, detail: ageUpClass(getClass(p.num_class)), kind: "returning" as const };
    })
    .filter((m): m is ClassMember => !!m)
    .sort((a, b) => b.value - a.value);
}

// Ranked board of all 18 teams by their returning core (best first), scored with
// the same diminishing-returns curve as the incoming classes.
export function returningBoard(): TeamClass[] {
  return BIG10_TEAMS.map((team) => {
    const members = returningMembers(team);
    return {
      team,
      teamSlug: toSlug(team),
      rank: 0,
      score: classScore(members.map((m) => m.value)),
      members,
    };
  })
    .sort((a, b) => b.score - a.score)
    .map((c, i) => ({ ...c, rank: i + 1 }));
}

// Ranked board of all 18 teams for one class kind.
export function classBoard(kind: ClassKind): TeamClass[] {
  return BIG10_TEAMS.map((team) => {
    const members = membersFor(team, kind);
    return {
      team,
      teamSlug: toSlug(team),
      rank: 0,
      score: classScore(members.map((m) => m.value)),
      members,
    };
  })
    .sort((a, b) => b.score - a.score)
    .map((c, i) => ({ ...c, rank: i + 1 }));
}
