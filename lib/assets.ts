import fs from "fs";
import path from "path";

// ─────────────────────────────────────────────
// Visual assets: ESPN headshots, ESPN team logos, team accent colors.
// Source data lives in /public (shipped as static JSON):
//   ncaa_player_espn_ids.json : { "Player Name": "5044426" }
//   ncaa_team_espn_ids.json   : { "ABBR": { espnId, espnAbbrev, name } }
//   ncaa_team_colors.json     : { "ABBR": "#13294B" }
// All lookups degrade gracefully (return null) if a file or key is missing.
// ─────────────────────────────────────────────

const PUBLIC_DIR = path.join(process.cwd(), "public");

function readJson<T>(filename: string): T {
  try {
    return JSON.parse(fs.readFileSync(path.join(PUBLIC_DIR, filename), "utf-8")) as T;
  } catch {
    return {} as T; // file not present yet — feature simply stays dark
  }
}

const PLAYER_IDS = readJson<Record<string, string>>("ncaa_player_espn_ids.json");
const TEAM_IDS = readJson<Record<string, { espnId: string; espnAbbrev?: string; name?: string }>>(
  "ncaa_team_espn_ids.json"
);
const TEAM_COLORS = readJson<Record<string, string>>("ncaa_team_colors.json");

// Our short team names ("Ohio St", "Michigan St", …) → the abbreviation keys
// used by the asset files.
const TEAM_ABBREV: Record<string, string> = {
  illinois: "ILL", indiana: "IU", iowa: "IOWA", maryland: "MD",
  michigan: "MICH", "michigan st": "MSU", minnesota: "MINN",
  nebraska: "NEB", northwestern: "NU", "ohio st": "OSU", oregon: "ORE",
  "penn st": "PSU", purdue: "PUR", rutgers: "RUTG", ucla: "UCLA",
  usc: "USC", washington: "WASH", wisconsin: "WIS",
};

// ncaa_team_colors.json omits several Big Ten schools — fill those in so every
// program has an accent color. The JSON stays the source of truth where present.
const TEAM_COLOR_FALLBACK: Record<string, string> = {
  MD: "#E21833", MINN: "#7A0019", NEB: "#E41C38", NU: "#4E2A84",
  PSU: "#041E42", RUTG: "#CC0033", USC: "#990000",
};

const ESPN_HEADSHOT = (id: string) =>
  `https://a.espncdn.com/i/headshots/mens-college-basketball/players/full/${id}.png`;
const ESPN_TEAM_LOGO = (id: string) =>
  `https://a.espncdn.com/combiner/i?img=/i/teamlogos/ncaa/500/${id}.png&h=400&w=400`;

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // strip diacritics
    .replace(/[.'']/g, "")
    .replace(/\bstate\b/g, "st")
    .replace(/\s+/g, " ")
    .trim();

const stripSuffix = (s: string) => s.replace(/ (jr|sr|ii|iii|iv|v)$/, "");

// ── player headshots ─────────────────────────────────────────────────

let _playerIndex: Map<string, string> | null = null;
function playerIndex(): Map<string, string> {
  if (_playerIndex) return _playerIndex;
  const m = new Map<string, string>();
  for (const [name, id] of Object.entries(PLAYER_IDS)) {
    const key = norm(name);
    if (!m.has(key)) m.set(key, id);
    const bare = stripSuffix(key); // suffix-insensitive, without clobbering exact keys
    if (!m.has(bare)) m.set(bare, id);
  }
  _playerIndex = m;
  return m;
}

export function playerEspnId(name: string): string | null {
  if (!name) return null;
  if (PLAYER_IDS[name]) return PLAYER_IDS[name]; // fast exact-match path
  const idx = playerIndex();
  const key = norm(name);
  return idx.get(key) ?? idx.get(stripSuffix(key)) ?? null;
}

export function playerHeadshotUrl(name: string): string | null {
  const id = playerEspnId(name);
  return id ? ESPN_HEADSHOT(id) : null;
}

// ── team logos + colors ──────────────────────────────────────────────

let _nameIndex: Map<string, string> | null = null;
function abbrevForTeam(team: string): string | null {
  if (!team) return null;
  const key = norm(team);
  if (TEAM_ABBREV[key]) return TEAM_ABBREV[key];
  const up = team.toUpperCase().trim();
  if (TEAM_IDS[up] || TEAM_COLORS[up]) return up; // already an abbreviation
  // best-effort: match the school portion of the ESPN team name
  // (e.g. a transfer's old school "Memphis" → "Memphis Tigers")
  if (!_nameIndex) {
    _nameIndex = new Map();
    for (const [ab, v] of Object.entries(TEAM_IDS)) {
      if (v.name) _nameIndex.set(norm(v.name), ab);
    }
  }
  for (const [full, ab] of _nameIndex) {
    if (full === key || full.startsWith(key + " ")) return ab;
  }
  return null;
}

export interface TeamAsset {
  abbrev: string | null;
  espnId: string | null;
  logo: string | null;
  color: string | null;
}

const _teamCache = new Map<string, TeamAsset>();
export function teamAsset(team: string): TeamAsset {
  const cached = _teamCache.get(team);
  if (cached) return cached;
  const abbrev = abbrevForTeam(team);
  const espnId = abbrev ? TEAM_IDS[abbrev]?.espnId ?? null : null;
  const color = abbrev ? TEAM_COLORS[abbrev] ?? TEAM_COLOR_FALLBACK[abbrev] ?? null : null;
  const asset: TeamAsset = {
    abbrev,
    espnId,
    logo: espnId ? ESPN_TEAM_LOGO(espnId) : null,
    color,
  };
  _teamCache.set(team, asset);
  return asset;
}

export function teamLogoUrl(team: string): string | null {
  return teamAsset(team).logo;
}

export function teamColor(team: string): string | null {
  return teamAsset(team).color;
}

// Some primary colors (navy, black) are too dark to read as accents on a
// near-black page. accentColor() returns a hue-preserving, brightened version
// safe for borders, labels, and headings; teamColor() stays the raw fill.
function clampLightness(hex: string, min = 0.5, max = 0.7): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const int = parseInt(m[1], 16);
  const r = (int >> 16) / 255;
  const g = ((int >> 8) & 255) / 255;
  const b = (int & 255) / 255;
  const max3 = Math.max(r, g, b);
  const min3 = Math.min(r, g, b);
  let h = 0;
  const l = (max3 + min3) / 2;
  const d = max3 - min3;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (d !== 0) {
    if (max3 === r) h = ((g - b) / d) % 6;
    else if (max3 === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const nl = Math.min(max, Math.max(min, l));
  // hsl → rgb
  const c = (1 - Math.abs(2 * nl - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const mm = nl - c / 2;
  let rr = 0, gg = 0, bb = 0;
  if (h < 60) [rr, gg, bb] = [c, x, 0];
  else if (h < 120) [rr, gg, bb] = [x, c, 0];
  else if (h < 180) [rr, gg, bb] = [0, c, x];
  else if (h < 240) [rr, gg, bb] = [0, x, c];
  else if (h < 300) [rr, gg, bb] = [x, 0, c];
  else [rr, gg, bb] = [c, 0, x];
  const toHex = (v: number) =>
    Math.round((v + mm) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(rr)}${toHex(gg)}${toHex(bb)}`;
}

export function accentColor(team: string, fallback = "#3b82f6"): string {
  const c = teamColor(team);
  return c ? clampLightness(c) : fallback;
}

// ── combined player avatar (headshot, with team-logo fallback) ───────

export interface PlayerAvatarData {
  headshot: string | null; // ESPN player headshot, if we have an id
  logo: string | null; // the team's ESPN logo
  src: string | null; // what to show: headshot ?? logo
  color: string | null; // the team's accent color
}

export function playerAvatar(name: string, team?: string): PlayerAvatarData {
  const headshot = playerHeadshotUrl(name);
  const t = team ? teamAsset(team) : null;
  return {
    headshot,
    logo: t?.logo ?? null,
    src: headshot ?? t?.logo ?? null,
    color: t?.color ?? null,
  };
}
