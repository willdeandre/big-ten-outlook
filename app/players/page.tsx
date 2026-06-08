import Link from "next/link";
import { BIG10_TEAMS, toSlug, buildRoster, loadRecruits, loadOutgoingPlayers } from "@/lib/data";
import { loadIncomingWithBpm } from "@/lib/models";
import { transferValue, recruitValueFromRank, playerValue } from "@/lib/value";
import { loadAllPlayers, nameSlug } from "@/lib/stats";
import { Nav, Pill, ValueBadge } from "@/components/ui";
import { PlayerAvatar } from "@/components/PlayerAvatar";

const ILLINI_ORANGE = "#E84A27";

const normName = (s: string) => s.toLowerCase().replace(/[.'']/g, "").trim();

// 0–100 value for a departing player, looked up from their last B1G box-score line.
// Their old team is in-conference, so no competition translation applies. Returns
// 0 when we have no stat line for them (they sort to the bottom).
function departingValue(name: string, team: string): number {
  const nk = normName(name);
  const tk = normName(team);
  const s = loadAllPlayers().find((p) => normName(p.name) === nk && normName(p.team) === tk);
  if (!s) return 0;
  return playerValue({ obpm: s.obpm, dbpm: s.dbpm, minPct: s.minPct, fromTeam: s.team }).value;
}

type Move = {
  name: string;
  team: string; // the Big Ten program gaining (In) or losing (Out) the player
  detail: string; // where they came from / where they're going
  value: number; // sort key & display: the player's 0–100 value (see lib/value.ts)
  kind: string;
  tone: "green" | "blue" | "red" | "purple" | "gray";
};

function buildIn(): Move[] {
  const transfers: Move[] = loadIncomingWithBpm()
    .filter((p) => Number.isFinite(p.bpm))
    .map((p) => ({
      name: p.name,
      team: p.newTeam,
      // projected to Big Ten level (competition-translated) and mapped onto the one
      // 0–100 scale, so a mid-major line isn't compared head-to-head with B1G
      // production and transfers/recruits rank on the same footing (see lib/value.ts).
      detail: p.oldTeam ? `from ${p.oldTeam}` : "transfer",
      value: transferValue(p).value,
      kind: "Transfer",
      tone: "green",
    }));

  const recruits: Move[] = loadRecruits().map((r) => ({
    name: r.name,
    team: r.college,
    detail: Number.isFinite(r.rank) ? `#${r.rank} recruit` : "unranked recruit",
    value: recruitValueFromRank(r.rank),
    kind: "Recruit",
    tone: "blue",
  }));

  return [...transfers, ...recruits].sort((a, b) => b.value - a.value);
}

function buildOut(): Move[] {
  // priority so a player who shows up twice (e.g. Sr who also transferred) keeps the truest label
  const priority: Record<string, number> = { Transfer: 3, Draft: 2, Graduated: 1 };

  const all: Move[] = loadOutgoingPlayers().map((p) => ({
    name: p.name,
    team: p.oldTeam,
    detail: p.newTeam ? `to ${p.newTeam}` : "transfer out",
    value: departingValue(p.name, p.oldTeam),
    kind: "Transfer",
    tone: "red",
  }));

  for (const team of BIG10_TEAMS) {
    const r = buildRoster(team);
    for (const d of r.draftDeclared) {
      all.push({ name: d.name, team, detail: "NBA Draft", value: departingValue(d.name, team), kind: "Draft", tone: "purple" });
    }
    for (const g of r.graduated) {
      all.push({ name: g.name, team, detail: "graduated", value: departingValue(g.name, team), kind: "Graduated", tone: "gray" });
    }
  }

  // dedupe by player+team, keeping the highest-priority label
  const byKey = new Map<string, Move>();
  for (const m of all) {
    const key = `${m.name.toLowerCase()}|${m.team.toLowerCase()}`;
    const prev = byKey.get(key);
    if (!prev || priority[m.kind] > priority[prev.kind]) byKey.set(key, m);
  }

  return [...byKey.values()].sort((a, b) => b.value - a.value);
}

function MoveRow({ m }: { m: Move }) {
  return (
    <div className="flex items-center gap-3 py-2 border-b border-gray-800/60 last:border-0">
      <PlayerAvatar name={m.name} team={m.team} size={28} />
      <div className="min-w-0 flex-1">
        <Link href={`/players/${nameSlug(m.name)}`} className="text-sm truncate block hover:text-white">
          {m.name}
        </Link>
        <div className="text-xs text-gray-500 truncate">
          <Link href={`/teams/${toSlug(m.team)}`} className="hover:text-gray-300">
            {m.team}
          </Link>{" "}
          · {m.detail}
        </div>
      </div>
      {m.value > 0 ? (
        <ValueBadge v={m.value} />
      ) : (
        <span className="text-[11px] text-gray-600 tabular-nums">—</span>
      )}
      <Pill tone={m.tone}>{m.kind}</Pill>
    </div>
  );
}

function MoveColumn({
  title,
  subtitle,
  accent,
  moves,
}: {
  title: string;
  subtitle: string;
  accent: string;
  moves: Move[];
}) {
  return (
    <div className="rounded-xl border border-gray-800 bg-gray-900/60 p-5">
      <div className="flex items-baseline justify-between mb-1">
        <h2 className="text-lg font-semibold" style={{ color: accent }}>
          {title}
        </h2>
        <span className="text-xs text-gray-500 tabular-nums">{moves.length}</span>
      </div>
      <p className="text-xs text-gray-500 mb-3">{subtitle}</p>
      {/* mobile: ~5 rows tall and scrollable; desktop: taller side-by-side columns */}
      <div className="max-h-76 md:max-h-144 overflow-y-auto pr-1">
        {moves.map((m, i) => (
          <MoveRow key={`${m.team}-${m.name}-${i}`} m={m} />
        ))}
      </div>
    </div>
  );
}

export default function PlayersIndex() {
  const inMoves = buildIn();
  const outMoves = buildOut();

  return (
    <main className="min-h-screen bg-gray-950 text-white">
      <div className="max-w-5xl mx-auto p-8">
      <Nav crumbs={[{ label: "Home", href: "/" }, { label: "Player Movement" }]} />
      <div className="flex items-center gap-3 mb-1">
        <span className="inline-block h-6 w-1.5 rounded-sm" style={{ background: ILLINI_ORANGE }} />
        <h1 className="text-3xl font-bold">Big Ten Player Movement</h1>
      </div>
      <p className="text-gray-400 mb-8 text-sm max-w-2xl">
        Who each program is gaining and losing this offseason — transfers, recruits, graduations, and
        draft departures. Both columns are ranked by each player&apos;s 0–100 value (shown on the
        right) — one comparable scale across player types: box production competition-adjusted to B1G
        level and blended with role, with recruits placed via the fitted freshman prior.
      </p>

      {/* desktop: In left / Out right · mobile: In on top, Out below */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <MoveColumn
          title="In ↓"
          subtitle="Incoming transfers & recruits"
          accent="#4ade80"
          moves={inMoves}
        />
        <MoveColumn
          title="Out ↑"
          subtitle="Transfers out, graduations & draft"
          accent="#f87171"
          moves={outMoves}
        />
      </div>
      </div>
    </main>
  );
}
