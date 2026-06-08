import fs from "fs";
import path from "path";
import Papa from "papaparse";

const DATA_DIR = path.join(process.cwd(), "data");

function readCsv(filename: string): string {
  const raw = fs.readFileSync(path.join(DATA_DIR, filename), "utf-8");
  return raw.replace(/^﻿/, ""); // strip BOM
}

// ─────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────

export interface CurrentPlayer {
  team: string;
  num_class: string; // e.g. "#23 Fr"
  height: string;
  name: string;
  min_pct: string;
}

export interface OutgoingPlayer {
  class: string;
  name: string;
  newTeam: string;
  oldTeam: string;
  min_pct: string;
}

export interface IncomingPlayer {
  class: string;
  height: string;
  name: string;
  newTeam: string;
  oldTeam: string;
  min_pct: string;
}

export interface Recruit {
  name: string;
  pos: string;
  height: string;
  city: string;
  college: string;
  rank: number; // 247Sports composite national rank (1 = best); NaN if unranked
  rating247: string; // 247 composite grade (0–100), "" if none
}

// ─────────────────────────────────────────────
// Loaders
// ─────────────────────────────────────────────

export function loadCurrentPlayers(): CurrentPlayer[] {
  const { data } = Papa.parse<CurrentPlayer>(readCsv("big10_players_min20.csv"), {
    header: true,
    skipEmptyLines: true,
  });
  return data;
}

// outgoingPlayers.csv has duplicate "Player" headers:
// [0] Rk  [1] Player(class)  [2] height  [3] Player(name)  [4] newTeam  [5] oldTeam  [6] MinPercent
export function loadOutgoingPlayers(): OutgoingPlayer[] {
  const { data } = Papa.parse<string[]>(readCsv("transfers/outgoingPlayers.csv"), {
    header: false,
    skipEmptyLines: true,
  });
  return data.slice(1).map((row) => ({
    class: row[1],
    name: row[3],
    newTeam: row[4],
    oldTeam: row[5],
    min_pct: row[6],
  }));
}

// 2026 Big Ten commitments from 247Sports. Headers:
//   College,Player,Position,Height,Weight,Rating_247,Composite_Rank,Status,Commit_Date,High_School,City,State
// Composite_Rank is the national rank (1 = best); blank for unranked commits.
export function loadRecruits(): Recruit[] {
  const { data } = Papa.parse<Record<string, string>>(
    readCsv("recruiting/bigten_2026_commits.csv"),
    { header: true, skipEmptyLines: true }
  );
  return data
    .map((r) => ({
      name: (r["Player"] ?? "").trim(),
      pos: (r["Position"] ?? "").trim(),
      height: (r["Height"] ?? "").trim(),
      city: (r["City"] ?? "").trim(),
      college: normalizeCollegeName((r["College"] ?? "").trim()),
      rank: parseInt((r["Composite_Rank"] ?? "").trim(), 10), // NaN when blank = unranked
      rating247: (r["Rating_247"] ?? "").trim(),
    }))
    .filter((r) => r.name);
}

// incomingPlayers.csv: [0] Rk  [1] class  [2] height  [3] player  [4] newTeam  [5] oldTeam  [6] Min%
export function loadIncomingPlayers(): IncomingPlayer[] {
  const { data } = Papa.parse<string[]>(readCsv("transfers/incomingPlayers.csv"), {
    header: false,
    skipEmptyLines: true,
  });
  return data.slice(1).map((row) => ({
    class: row[1],
    height: row[2],
    name: row[3],
    newTeam: row[4],
    oldTeam: row[5],
    min_pct: row[6],
  }));
}

// draft-declarations.csv: players who declared for the NBA draft (not returning).
// [0] player  [1] team
export interface DraftDeclaration {
  name: string;
  team: string;
}
export function loadDraftDeclarations(): DraftDeclaration[] {
  const { data } = Papa.parse<string[]>(readCsv("draft-declarations.csv"), {
    header: false,
    skipEmptyLines: true,
  });
  return data
    .slice(1)
    .map((row) => ({ name: (row[0] ?? "").trim(), team: (row[1] ?? "").trim() }))
    .filter((d) => d.name);
}

// ─────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────

// Strip periods so "Ohio St." matches "Ohio St"
function normalize(team: string) {
  return team.replace(/\./g, "").trim();
}

// Map full names used in recruit CSV to our short forms
function normalizeCollegeName(name: string): string {
  return name
    .replace(/\bOhio State\b/i, "Ohio St")
    .replace(/\bMichigan State\b/i, "Michigan St")
    .replace(/\bPenn State\b/i, "Penn St")
    .trim();
}

export function getClass(num_class: string): string {
  const parts = num_class.trim().split(" ");
  return parts[parts.length - 1]; // "Fr" | "So" | "Jr" | "Sr"
}

// Advance an eligibility class one year for the forward-looking 2026–27 view:
// Fr→So→Jr→Sr. Sr and anything else (Gr, 5th) pass through unchanged. Display
// ONLY — getClass() stays raw so roster logic (e.g. senior ⇒ graduated) is intact.
export function ageUpClass(cls: string): string {
  const next: Record<string, string> = { Fr: "So", So: "Jr", Jr: "Sr" };
  return next[cls.trim()] ?? cls;
}

export function toSlug(team: string): string {
  return normalize(team).toLowerCase().replace(/\s+/g, "-");
}

export function fromSlug(slug: string): string {
  return BIG10_TEAMS.find((t) => toSlug(t) === slug) ?? slug;
}

// ─────────────────────────────────────────────
// Roster logic
// ─────────────────────────────────────────────

export const BIG10_TEAMS = [
  "Illinois", "Indiana", "Iowa", "Maryland", "Michigan",
  "Michigan St", "Minnesota", "Nebraska", "Northwestern", "Ohio St",
  "Oregon", "Penn St", "Purdue", "Rutgers", "UCLA",
  "USC", "Washington", "Wisconsin",
];

export interface RosterSnapshot {
  team: string;
  returning: CurrentPlayer[];
  graduated: CurrentPlayer[];
  transferredOut: OutgoingPlayer[];
  transferredIn: IncomingPlayer[];
  recruits: Recruit[];
  draftDeclared: CurrentPlayer[]; // declared for the NBA draft — not returning
}

export function buildRoster(team: string): RosterSnapshot {
  const slug = normalize(team);

  const current = loadCurrentPlayers().filter(
    (p) => normalize(p.team) === slug
  );
  const outgoing = loadOutgoingPlayers().filter(
    (p) => normalize(p.oldTeam) === slug
  );
  const incoming = loadIncomingPlayers().filter(
    (p) => normalize(p.newTeam) === slug
  );

  const outgoingNames = new Set(outgoing.map((p) => p.name.toLowerCase()));

  const declaredNames = new Set(
    loadDraftDeclarations()
      .filter((d) => normalize(d.team) === slug)
      .map((d) => d.name.toLowerCase())
  );
  const draftDeclared = current.filter((p) => declaredNames.has(p.name.toLowerCase()));

  const graduated = current.filter((p) => getClass(p.num_class) === "Sr");
  const graduatedNames = new Set(graduated.map((p) => p.name.toLowerCase()));

  const returning = current.filter(
    (p) =>
      !graduatedNames.has(p.name.toLowerCase()) &&
      !outgoingNames.has(p.name.toLowerCase()) &&
      !declaredNames.has(p.name.toLowerCase())
  );

  const recruits = loadRecruits().filter(
    (r) => normalize(r.college) === slug
  );

  return { team, returning, graduated, transferredOut: outgoing, transferredIn: incoming, recruits, draftDeclared };
}
