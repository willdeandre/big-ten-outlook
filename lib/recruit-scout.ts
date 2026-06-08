import fs from "fs";
import path from "path";
import type { DefenseTip } from "./models";
import { recruitValueFromRank } from "./value";
import { nameSlug } from "./stats";

// ─────────────────────────────────────────────
// Incoming-freshman scouting.
//
// Box-score scout cards (lib/models.ts) exclude freshmen — no college line
// exists. The only scouting signal we have on them is their 247Sports written
// evaluation, scraped into data/recruiting/recruit-bios.json. We read those
// bios and hand-map the clear signals onto the SAME DefenseTip vocabulary the
// box-score cards use (data/recruiting/recruit-scout.json), so a freshman slots
// into the team scouting report alongside returners and transfers.
//
// Deliberately sparse: many freshmen carry one tip or none. A bio that is all
// projection (no concrete production) gets no tips rather than invented ones.
// ─────────────────────────────────────────────

const RECRUIT_DIR = path.join(process.cwd(), "data", "recruiting");

function readJson<T>(filename: string): T {
  try {
    return JSON.parse(fs.readFileSync(path.join(RECRUIT_DIR, filename), "utf-8")) as T;
  } catch {
    return {} as T; // feature stays dark if the data isn't present
  }
}

interface BioRecord {
  name: string;
  college: string;
  position: string;
  composite_rank: string;
  player_id: string;
  slug: string;
  url: string;
  bio: string;
  headshot: string;
  evaluated: string;
  evaluator: string;
}

interface ScoutFile {
  tips?: Record<string, { name: string; college: string; tips: DefenseTip[] }>;
}

export interface RecruitScoutCard {
  name: string;
  team: string; // Big Ten team name (e.g. "Ohio St")
  pos: string;
  rank: number | null; // 247 composite national rank
  value: number; // 0–100 projected value, same scale as returners/transfers
  headshot: string | null;
  url: string; // 247Sports profile / full bio
  bio: string;
  tips: DefenseTip[]; // empty => scouted, but no clear tendency from the film
}

// 247Sports / commit-sheet college names → the app's short team names.
function collegeToTeam(college: string): string {
  return college
    .replace(/\bOhio State\b/i, "Ohio St")
    .replace(/\bMichigan State\b/i, "Michigan St")
    .replace(/\bPenn State\b/i, "Penn St")
    .trim();
}

const norm = (s: string) => s.replace(/\./g, "").trim().toLowerCase();

let _cards: RecruitScoutCard[] | null = null;
function allCards(): RecruitScoutCard[] {
  if (_cards) return _cards;
  const bios = readJson<BioRecord[]>("recruit-bios.json");
  const scout = readJson<ScoutFile>("recruit-scout.json").tips ?? {};
  _cards = (Array.isArray(bios) ? bios : [])
    .filter((b) => b.bio) // only freshmen we actually have an evaluation for
    .map((b) => {
      const rank = parseInt(b.composite_rank, 10);
      const ranked = Number.isFinite(rank);
      return {
        name: b.name,
        team: collegeToTeam(b.college),
        pos: b.position,
        rank: ranked ? rank : null,
        value: recruitValueFromRank(ranked ? rank : NaN),
        headshot: b.headshot || null,
        url: b.url,
        bio: b.bio,
        tips: scout[b.player_id]?.tips ?? [],
      };
    });
  return _cards;
}

// Freshmen with a scouting bio for one team, best recruits first. Includes those
// with no tips (shown as "no clear tendency yet") — exclude them at the call
// site if you only want flagged players.
export function teamRecruitScout(team: string): RecruitScoutCard[] {
  const key = norm(team);
  return allCards()
    .filter((c) => norm(c.team) === key)
    .sort((a, b) => (a.rank ?? 9999) - (b.rank ?? 9999));
}

export interface RecruitProfile {
  url: string; // 247Sports profile (the source of all the detail)
  bio: string; // scouting evaluation prose ("" if none written yet)
  evaluator: string;
  evaluated: string;
  tips: DefenseTip[];
}

// One recruit's 247Sports profile + scouting bio, looked up by name. Returns null
// for recruits we never scraped (outside the rankings file). Keyed on nameSlug so
// it lines up with the /players/[slug] route. Note: this reads every scraped
// recruit, including those with an empty bio (we still have their 247 URL).
let _bySlug: Map<string, RecruitProfile> | null = null;
export function recruitProfile(name: string): RecruitProfile | null {
  if (!_bySlug) {
    const bios = readJson<BioRecord[]>("recruit-bios.json");
    const scout = readJson<ScoutFile>("recruit-scout.json").tips ?? {};
    _bySlug = new Map(
      (Array.isArray(bios) ? bios : []).map((b) => [
        nameSlug(b.name),
        { url: b.url, bio: b.bio, evaluator: b.evaluator, evaluated: b.evaluated, tips: scout[b.player_id]?.tips ?? [] },
      ])
    );
  }
  return _bySlug.get(nameSlug(name)) ?? null;
}
