import fs from "fs";
import path from "path";
import Papa from "papaparse";
import { BIG10_TEAMS, toSlug } from "./data";

const DATA_DIR = path.join(process.cwd(), "data");

function readCsv(filename: string): string {
  const raw = fs.readFileSync(path.join(DATA_DIR, filename), "utf-8");
  return raw.replace(/^﻿/, "");
}

function num(v: string | undefined): number {
  if (v === undefined) return NaN;
  const n = parseFloat(String(v).replace(/[^0-9.\-]/g, ""));
  return Number.isFinite(n) ? n : NaN;
}

// parse a BartTorvik "made-attempted" cell like "67-180" -> {made, att}
function shotSplit(cell: string | undefined): { made: number; att: number } {
  if (!cell) return { made: 0, att: 0 };
  const m = String(cell).match(/(\d+)\s*-\s*(\d+)/);
  if (!m) return { made: 0, att: 0 };
  return { made: parseInt(m[1], 10), att: parseInt(m[2], 10) };
}

// ─────────────────────────────────────────────
// Player advanced stats + shot profile (from *_teamstat.csv)
// ─────────────────────────────────────────────
// NOTE: BartTorvik export has a phantom extra header column, so DATA rows are
// shifted one to the LEFT of the header. Verified column map (0-indexed data):
//   0 num_class · 1 height · 2 name · 3 Min% · 4 PRPG! · 5 BPM · 6 OBPM · 7 DBPM
//   8 ORtg · 9 Usg · 10 eFG · 11 TS · 12 OR% · 13 DR% · 14 Ast% · 15 TO% · 16 Blk%
//   17 Stl% · 18 FTR · 19 Dunks(m-a) 20 Dunks% · 21 Close2 22 Close2% · 23 Far2 24 Far2%
//   25 FT 26 FT% · 27 2P 28 2P% · 29 3P 30 3P%

export interface PlayerStat {
  team: string;
  teamSlug: string;
  slug: string;
  name: string;
  numClass: string; // "#23 Sr"
  cls: string; // "Sr"
  number: string; // "23"
  height: string;
  minPct: number;
  prpg: number; // points responsible per game (BartTorvik value metric)
  bpm: number;
  obpm: number;
  dbpm: number;
  ortg: number;
  usg: number;
  efg: number;
  ts: number;
  orPct: number;
  drPct: number;
  astPct: number;
  toPct: number;
  blkPct: number;
  stlPct: number;
  ftr: number;
  // shot profile
  dunk: { made: number; att: number };
  close2: { made: number; att: number };
  far2: { made: number; att: number };
  twoP: { made: number; att: number };
  threeP: { made: number; att: number };
  ft: { made: number; att: number };
  threePct: number; // 3P%  (0-1)
  twoPct: number;
}

export function nameSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[.'']/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function teamStatFile(team: string): string {
  // file names use underscores; "Illinois" file is lowercase in the dump
  const candidates = [
    `teamstat/${team.replace(/\s+/g, "_")}_teamstat.csv`,
    `teamstat/${team.replace(/\s+/g, "_").toLowerCase()}_teamstat.csv`,
  ];
  for (const c of candidates) {
    if (fs.existsSync(path.join(DATA_DIR, c))) return c;
  }
  return candidates[0];
}

let _playerCache: PlayerStat[] | null = null;

export function loadAllPlayers(): PlayerStat[] {
  if (_playerCache) return _playerCache;
  const out: PlayerStat[] = [];
  for (const team of BIG10_TEAMS) {
    const { data } = Papa.parse<string[]>(readCsv(teamStatFile(team)), {
      header: false,
      skipEmptyLines: true,
    });
    for (const row of data.slice(1)) {
      const name = (row[2] ?? "").trim();
      const numClass = (row[0] ?? "").trim();
      const minPct = num(row[3]);
      // filter junk trailing rows ("Show Chart", "Link to these results", blanks)
      if (!name || !numClass.startsWith("#") || !Number.isFinite(minPct)) continue;
      const cls = numClass.split(/\s+/).pop() ?? "";
      const number = (numClass.match(/#(\d+)/)?.[1]) ?? "";
      const threeP = shotSplit(row[29]);
      const twoP = shotSplit(row[27]);
      out.push({
        team,
        teamSlug: toSlug(team),
        slug: nameSlug(name),
        name,
        numClass,
        cls,
        number,
        height: (row[1] ?? "").trim(),
        minPct,
        prpg: num(row[4]),
        bpm: num(row[5]),
        obpm: num(row[6]),
        dbpm: num(row[7]),
        ortg: num(row[8]),
        usg: num(row[9]),
        efg: num(row[10]),
        ts: num(row[11]),
        orPct: num(row[12]),
        drPct: num(row[13]),
        astPct: num(row[14]),
        toPct: num(row[15]),
        blkPct: num(row[16]),
        stlPct: num(row[17]),
        ftr: num(row[18]),
        dunk: shotSplit(row[19]),
        close2: shotSplit(row[21]),
        far2: shotSplit(row[23]),
        ft: shotSplit(row[25]),
        twoP,
        threeP,
        threePct: num(row[30]) || (threeP.att ? threeP.made / threeP.att : 0),
        twoPct: num(row[28]) || (twoP.att ? twoP.made / twoP.att : 0),
      });
    }
  }
  _playerCache = out;
  return out;
}

export function playersForTeam(team: string): PlayerStat[] {
  return loadAllPlayers().filter((p) => p.team === team);
}

export function getPlayer(slug: string): PlayerStat | undefined {
  return loadAllPlayers().find((p) => p.slug === slug);
}

// ─────────────────────────────────────────────
// Team game logs / four factors (from *_gamestat_2026.csv)
// ─────────────────────────────────────────────

export interface GameRow {
  date: string;
  opp: string;
  venue: string; // H / A / N
  result: string; // "W, 121-78"
  win: boolean;
  adjO: number;
  adjD: number;
  tempo: number;
  oEff: number;
  oEfg: number;
  oTo: number;
  oReb: number; // offensive rebound %
  oFtr: number;
  dEff: number;
  dEfg: number;
  dTo: number;
  dReb: number;
  dFtr: number;
}

export interface TeamProfile {
  team: string;
  teamSlug: string;
  games: GameRow[];
  wins: number;
  losses: number;
  tempo: number;
  adjO: number;
  adjD: number;
  // offensive four factors (season avg)
  oEfg: number;
  oTo: number;
  oReb: number; // team offensive rebound % — used by the open-three model
  oFtr: number;
  // defensive four factors
  dEfg: number;
  dTo: number;
  dReb: number;
  dFtr: number;
  homeMargin: number;
  awayMargin: number;
}

function gamestatFile(team: string): string {
  const candidates = [
    `gamestat/${team.replace(/\s+/g, "_")}_gamestat_2026.csv`,
    `gamestat/${team.replace(/\s+/g, "_").toLowerCase()}_gamestat_2026.csv`,
  ];
  for (const c of candidates) {
    if (fs.existsSync(path.join(DATA_DIR, c))) return c;
  }
  return candidates[0];
}

function avg(xs: number[]): number {
  const v = xs.filter((x) => Number.isFinite(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN;
}

const _profileCache = new Map<string, TeamProfile>();

export function teamProfile(team: string): TeamProfile {
  const cached = _profileCache.get(team);
  if (cached) return cached;
  const { data } = Papa.parse<string[]>(readCsv(gamestatFile(team)), {
    header: false,
    skipEmptyLines: true,
  });
  const games: GameRow[] = [];
  for (const row of data.slice(1)) {
    const opp = (row[6] ?? "").trim();
    const result = (row[8] ?? "").trim();
    // filter junk ("Link to these results")
    if (!opp || !/^[WL],/.test(result)) continue;
    const win = result.startsWith("W");
    games.push({
      date: (row[3] ?? "").trim(),
      opp,
      venue: (row[7] ?? "").trim(),
      result,
      win,
      adjO: num(row[9]),
      adjD: num(row[10]),
      tempo: num(row[11]),
      oEff: num(row[12]),
      oEfg: num(row[13]),
      oTo: num(row[14]),
      oReb: num(row[15]),
      oFtr: num(row[16]),
      dEff: num(row[17]),
      dEfg: num(row[18]),
      dTo: num(row[19]),
      dReb: num(row[20]),
      dFtr: num(row[21]),
    });
  }
  const margins = games.map((g) => {
    const m = g.result.match(/(\d+)-(\d+)/);
    if (!m) return 0;
    return parseInt(m[1], 10) - parseInt(m[2], 10);
  });
  const homeIdx = games.map((g, i) => (g.venue === "H" ? margins[i] : null)).filter((x): x is number => x !== null);
  const awayIdx = games.map((g, i) => (g.venue === "A" ? margins[i] : null)).filter((x): x is number => x !== null);

  const profile: TeamProfile = {
    team,
    teamSlug: toSlug(team),
    games,
    wins: games.filter((g) => g.win).length,
    losses: games.filter((g) => !g.win).length,
    tempo: avg(games.map((g) => g.tempo)),
    adjO: avg(games.map((g) => g.oEff)),
    adjD: avg(games.map((g) => g.dEff)),
    oEfg: avg(games.map((g) => g.oEfg)),
    oTo: avg(games.map((g) => g.oTo)),
    oReb: avg(games.map((g) => g.oReb)),
    oFtr: avg(games.map((g) => g.oFtr)),
    dEfg: avg(games.map((g) => g.dEfg)),
    dTo: avg(games.map((g) => g.dTo)),
    dReb: avg(games.map((g) => g.dReb)),
    dFtr: avg(games.map((g) => g.dFtr)),
    homeMargin: avg(homeIdx),
    awayMargin: avg(awayIdx),
  };
  _profileCache.set(team, profile);
  return profile;
}

// league percentile rank helper (0-1, higher = better given direction)
export function percentile(value: number, pool: number[], higherIsBetter = true): number {
  const v = pool.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length || !Number.isFinite(value)) return 0.5;
  const below = v.filter((x) => x < value).length;
  const p = below / v.length;
  return higherIsBetter ? p : 1 - p;
}
