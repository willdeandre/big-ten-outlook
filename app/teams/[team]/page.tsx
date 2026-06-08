import Link from "next/link";
import { notFound } from "next/navigation";
import {
  BIG10_TEAMS,
  buildRoster,
  fromSlug,
  toSlug,
  ageUpClass,
  type CurrentPlayer,
  type IncomingPlayer,
  type OutgoingPlayer,
  type Recruit,
} from "@/lib/data";
import { teamProfile, percentile, playersForTeam } from "@/lib/stats";
import {
  projectTeam,
  projectLeague,
  projectedOffense,
  projectedDefense,
  projectedOffensiveIdentity,
  leagueProjectedIdentity,
  loadIncomingWithBpm,
  teamScoutCards,
  type ProjectedPlayer,
  type Pos,
  type DefenderCard,
} from "@/lib/models";
import { Nav, Card, SectionLabel, ValueBadge, Pill } from "@/components/ui";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { Avatar } from "@/components/Avatar";
import { ScoutNotes } from "@/components/ScoutNotes";
import { teamRecruitScout, type RecruitScoutCard as RecruitScout } from "@/lib/recruit-scout";
import { playerHref } from "@/lib/playerLinks";
import { teamLogoUrl, accentColor } from "@/lib/assets";
import { playerValue, transferValue, recruitValue } from "@/lib/value";

export function generateStaticParams() {
  return BIG10_TEAMS.map((team) => ({ team: toSlug(team) }));
}

function PlayerRow({
  name,
  cls,
  minPct,
  tag,
  team,
  right,
}: {
  name: string;
  cls: string;
  minPct: string;
  tag?: string;
  team: string;
  right?: React.ReactNode; // overrides the trailing min% when provided
}) {
  const href = playerHref(name);
  const inner = (
    <div className="flex items-center justify-between py-2 border-b border-gray-800 last:border-0">
      <div className="flex items-center gap-3 min-w-0">
        <span className="text-xs w-7 text-gray-500 font-mono shrink-0">{cls}</span>
        <PlayerAvatar name={name} team={team} size={28} />
        <span className={`text-sm truncate ${href ? "text-white hover:text-blue-400" : "text-white"}`}>
          {name}
        </span>
        {tag && <span className="text-xs px-2 py-0.5 rounded-full bg-gray-800 text-gray-400 shrink-0">{tag}</span>}
      </div>
      <span className="text-xs text-gray-500 font-mono shrink-0">
        {right ?? (minPct ? `${minPct}%` : "")}
      </span>
    </div>
  );
  return href ? <Link href={href}>{inner}</Link> : inner;
}

const POS_COLUMNS: { pos: Pos; label: string; full: string }[] = [
  { pos: "PG", label: "PG", full: "Point" },
  { pos: "SG", label: "SG", full: "Shooting" },
  { pos: "SF", label: "SF", full: "Small Fwd" },
  { pos: "PF", label: "PF", full: "Power Fwd" },
  { pos: "C", label: "C", full: "Center" },
];

function DepthChart({
  rotation,
  team,
  accent,
  valueOf,
}: {
  rotation: ProjectedPlayer[];
  team: string;
  accent: string;
  valueOf: (r: ProjectedPlayer) => number | null;
}) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
      {POS_COLUMNS.map(({ pos, label, full }) => {
        // starters on top: most projected minutes first, then BPM
        const players = rotation
          .filter((r) => r.pos === pos)
          .sort((a, b) => b.minShare - a.minShare || b.bpm - a.bpm)
          .slice(0, 5); // starter + up to 4 deep
        return (
          <div key={pos}>
            <div className="mb-2 text-center pb-1.5" style={{ borderBottom: `2px solid ${accent}` }}>
              <div className="text-sm font-bold uppercase tracking-wider text-gray-200 font-(family-name:--font-oswald)">
                {label}
              </div>
              <div className="text-[9px] uppercase tracking-wider text-gray-600">{full}</div>
            </div>
            <div className="space-y-1.5">
              {players.length === 0 ? (
                <p className="text-[10px] text-gray-700 text-center py-2">—</p>
              ) : (
                players.map((r) => {
                  const href = playerHref(r.name);
                  const tone =
                    r.kind === "transfer"
                      ? "border-green-900/60 bg-green-950/30"
                      : r.kind === "recruit"
                      ? "border-purple-900/60 bg-purple-950/30"
                      : "border-gray-800 bg-gray-900/40";
                  const val = valueOf(r);
                  const card = (
                    <div className={`rounded border ${tone} px-2 py-1.5 flex items-center gap-2`}>
                      <PlayerAvatar name={r.name} team={team} size={24} />
                      <div className="text-xs leading-tight truncate flex-1 min-w-0" title={r.name}>
                        {r.name}
                      </div>
                      {val != null && <ValueBadge v={val} />}
                    </div>
                  );
                  return href ? (
                    <Link key={r.name} href={href} className="block hover:opacity-80">
                      {card}
                    </Link>
                  ) : (
                    <div key={r.name}>{card}</div>
                  );
                })
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// A projected four-factor bar: bar = percentile vs the projected B1G, a colored
// delta shows the move off last year's actual, and the sub-line is the 2025–26 value.
function IdentityBar({
  label,
  current,
  projected,
  pct,
  goodHigh = true,
  decimals = 1,
  unit = "",
  carried = false,
}: {
  label: string;
  current: number;
  projected: number;
  pct: number;
  goodHigh?: boolean;
  decimals?: number;
  unit?: string;
  carried?: boolean;
}) {
  const p = Math.max(0, Math.min(1, pct));
  const strength = goodHigh ? p : 1 - p;
  const hue = Math.round(strength * 130);
  const delta = projected - current;
  const flat = Math.abs(delta) < 0.05;
  const better = goodHigh ? delta > 0 : delta < 0;
  const deltaColor = flat ? "#6b7280" : better ? "#4ade80" : "#f87171";
  return (
    <div className="flex items-center gap-3 text-xs py-1">
      <div className="w-36 shrink-0">
        <div className="text-gray-300">{label}</div>
        <div className="text-[10px] text-gray-600">
          {carried ? "scheme — carried" : `2025–26: ${current.toFixed(decimals)}${unit}`}
        </div>
      </div>
      <div className="flex-1 h-2 rounded-full bg-gray-800 overflow-hidden">
        <div className="h-full rounded-full" style={{ width: `${p * 100}%`, backgroundColor: `hsl(${hue} 70% 50%)` }} />
      </div>
      <div className="w-20 text-right tabular-nums">
        <span className="text-gray-200">{projected.toFixed(decimals)}{unit}</span>
        {!carried && !flat && (
          <span className="ml-1 text-[10px]" style={{ color: deltaColor }}>
            {delta > 0 ? "▲" : "▼"}
            {Math.abs(delta).toFixed(1)}
          </span>
        )}
      </div>
    </div>
  );
}

// One BPM box — signed, colored by sign — half of the OBPM/DBPM split.
function BpmBox({ label, value }: { label: string; value: number }) {
  const color = value >= 1 ? "#4ade80" : value <= -1 ? "#f87171" : "#d1d5db";
  return (
    <div className="rounded-md border border-gray-800 bg-gray-950/50 px-2 py-1.5 text-center">
      <div className="text-lg font-bold tabular-nums leading-none font-(family-name:--font-oswald)" style={{ color }}>
        {value >= 0 ? "+" : ""}
        {value.toFixed(1)}
      </div>
      <div className="mt-1 text-[9px] uppercase tracking-[0.15em] text-gray-500">{label}</div>
    </div>
  );
}

// A defensive scouting card: big headshot, value + projected BPM split, and terse
// pill+stat tips. Players with nothing notable just say "guard straight up".
function ScoutCard({ card, team }: { card: DefenderCard; team: string }) {
  return (
    <div className="flex flex-col rounded-xl border border-gray-800 bg-gray-900/40 p-4">
      {/* header */}
      <div className="flex items-center gap-3">
        <PlayerAvatar name={card.name} team={team} size={52} rounded="lg" />
        <div className="min-w-0 flex-1">
          <Link href={`/players/${card.slug}`} className="font-semibold text-sm hover:text-blue-400 truncate block">
            {card.name}
          </Link>
          <div className="text-[11px] text-gray-500 truncate">
            {card.pos} · {ageUpClass(card.cls)} ·{" "}
            {card.kind === "transfer" ? (
              <span className="text-green-500">← {card.from}</span>
            ) : (
              `${card.minPct.toFixed(0)}% min`
            )}
          </div>
        </div>
        <ValueBadge v={card.value} />
      </div>

      {/* projected BPM split — two boxes spanning the card */}
      <div className="grid grid-cols-2 gap-2 mt-3">
        <BpmBox label="OBPM" value={card.obpm} />
        <BpmBox label="DBPM" value={card.dbpm} />
      </div>

      {/* tips — pill carries the directive, the line the stat */}
      {card.tips.length > 0 ? (
        <div className="mt-3 space-y-1.5">
          {card.tips.map((t) => (
            <div key={t.kind} className="flex items-center gap-2">
              <Pill tone={t.tone}>{t.label}</Pill>
              <span className="text-[11px] tabular-nums text-gray-400 truncate">{t.note}</span>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-3 text-[11px] text-gray-600">No standout tendencies — guard straight up.</p>
      )}

      <ScoutNotes noteKey={`${team}:${card.slug}`} />
    </div>
  );
}

// An incoming freshman's scouting card. Mirrors ScoutCard, but there's no
// college box score yet — the read comes from the 247Sports evaluation, so we
// show the composite rank in place of minutes/BPM. The name links to the
// player's profile page, which carries the link out to the full 247 bio.
function RecruitScoutCard({ card, accent, team }: { card: RecruitScout; accent: string; team: string }) {
  return (
    <div className="flex flex-col rounded-xl border border-gray-800 bg-gray-900/40 p-4">
      <div className="flex items-center gap-3">
        {/* 247 headshots are opaque rectangles, so the Avatar's inset accent ring
            is hidden behind the photo — re-draw the same 1px ring on top of it. */}
        <span className="relative inline-flex shrink-0">
          <Avatar name={card.name} src={card.headshot} color={accent} size={52} rounded="lg" />
          <span
            aria-hidden
            className="absolute inset-0 pointer-events-none"
            style={{ borderRadius: Math.round(52 * 0.28), boxShadow: `inset 0 0 0 1px ${accent}66` }}
          />
        </span>
        <div className="min-w-0 flex-1">
          {playerHref(card.name) ? (
            <Link href={playerHref(card.name)!} className="font-semibold text-sm hover:text-blue-400 truncate block">
              {card.name}
            </Link>
          ) : (
            <span className="font-semibold text-sm truncate block">{card.name}</span>
          )}
          <div className="text-[11px] text-gray-500 truncate">
            Fr{card.pos ? ` · ${card.pos}` : ""} · {card.rank ? `#${card.rank} recruit` : "recruit"}
          </div>
        </div>
        <ValueBadge v={card.value} />
      </div>

      {card.tips.length > 0 ? (
        <div className="mt-3 space-y-1.5">
          {card.tips.map((t) => (
            <div key={t.kind} className="flex items-center gap-2">
              <Pill tone={t.tone}>{t.label}</Pill>
              <span className="text-[11px] text-gray-400 truncate">{t.note}</span>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-3 text-[11px] text-gray-600">No clear tendency from HS film yet.</p>
      )}

      <ScoutNotes noteKey={`${team}:${card.name}`} />
    </div>
  );
}

// A roster sub-group (header + rows) rendered inside an IN / OUT column — no card.
function SubSection({
  title,
  color,
  count,
  children,
}: {
  title: string;
  color: string;
  count: number;
  children: React.ReactNode;
}) {
  if (count === 0) return null; // hide empty sub-groups entirely
  return (
    <div className="mb-4 last:mb-0">
      <div className="flex items-center justify-between mb-1.5">
        <h3 className={`text-xs font-semibold uppercase tracking-wider ${color}`}>{title}</h3>
        <span className="text-xs text-gray-500">{count}</span>
      </div>
      {children}
    </div>
  );
}

export default async function TeamPage({ params }: { params: Promise<{ team: string }> }) {
  const { team: slug } = await params;
  if (!BIG10_TEAMS.some((t) => toSlug(t) === slug)) notFound();
  const team = fromSlug(slug);

  const { returning, graduated, transferredOut, transferredIn, recruits, draftDeclared } = buildRoster(team);
  const prof = teamProfile(team);
  const proj = projectTeam(team);
  const projRank = projectLeague().find((p) => p.team === team)?.rank;
  // last year's actual B1G finish: all 18 teams ranked by real net efficiency (adjO − adjD)
  const lastRank =
    BIG10_TEAMS.map((t) => {
      const p = teamProfile(t);
      return { team: t, net: p.adjO - p.adjD };
    })
      .sort((a, b) => b.net - a.net)
      .findIndex((x) => x.team === team) + 1;
  const offOut = projectedOffense(team);
  const defOut = projectedDefense(team);
  const scoutCards = teamScoutCards(team);
  const recruitScoutCards = teamRecruitScout(team);

  // incoming transfers' last-year advanced line, keyed by normalized name
  const incKey = (n: string) => n.toLowerCase().replace(/[.'']/g, "").trim();
  const incBpm = new Map(
    loadIncomingWithBpm()
      .filter((p) => p.newTeam.replace(/\./g, "").trim() === team.replace(/\./g, "").trim())
      .map((p) => [incKey(p.name), p])
  );

  // ── unified 0–100 player value ──────────────────────────────────────
  // B1G players (returning / leaving) keyed by name → their advanced line.
  const statByName = new Map(playersForTeam(team).map((s) => [incKey(s.name), s]));
  const recruitByName = new Map(recruits.map((r) => [incKey(r.name), r]));
  // value numbers (0–100) by roster kind
  const b1gVal = (name: string) => {
    const s = statByName.get(incKey(name));
    return s ? playerValue({ obpm: s.obpm, dbpm: s.dbpm, minPct: s.minPct, fromTeam: team }).value : null;
  };
  const inVal = (name: string) => {
    const d = incBpm.get(incKey(name));
    return d ? transferValue(d).value : null;
  };
  const recVal = (name: string) => {
    const r = recruitByName.get(incKey(name));
    return r ? recruitValue(r).value : null;
  };
  // depth-chart players carry a kind, so route to the right value source
  const rotationValue = (r: ProjectedPlayer) =>
    r.kind === "transfer" ? inVal(r.name) : r.kind === "recruit" ? recVal(r.name) : b1gVal(r.name);
  const badge = (v: number | null) => (v != null ? <ValueBadge v={v} /> : undefined);
  const b1gBadge = (name: string) => badge(b1gVal(name));
  const inBadge = (name: string) => badge(inVal(name));

  // projected 2026–27 offensive identity, percentiled vs the projected league
  const ident = projectedOffensiveIdentity(team);
  const leagueIdent = leagueProjectedIdentity();
  const idPool = {
    efg: leagueIdent.map((x) => x.id.efg.projected),
    to: leagueIdent.map((x) => x.id.to.projected),
    oReb: leagueIdent.map((x) => x.id.oReb.projected),
    tempo: leagueIdent.map((x) => x.id.tempo.projected),
  };

  // split returners into rotation vs deep-bench reserves for display
  const RESERVE_CUTOFF = 30;
  const min = (p: CurrentPlayer) => parseFloat(p.min_pct) || 0;
  const returningRotation = returning.filter((p) => min(p) >= RESERVE_CUTOFF);
  const returningReserves = returning.filter((p) => min(p) < RESERVE_CUTOFF);

  // Hide transfers-out who barely played: under 10% minutes their BPM is small-
  // sample noise, so the 0–100 value badge misreads (a garbage-time hot streak
  // looks like a star). Matches the OUT_MIN_PCT cutoff on the rankings board.
  const OUT_MIN_PCT = 10;
  const transfersOutShown = transferredOut.filter((p) => {
    const s = statByName.get(incKey(p.name));
    return !(s && s.minPct < OUT_MIN_PCT); // keep unless positively identified as sub-threshold
  });

  const accent = accentColor(team);
  const logo = teamLogoUrl(team);

  return (
    <main className="min-h-screen bg-[#050505] text-white overflow-x-hidden">
      <div className="mx-auto max-w-5xl px-6 py-10">
        <Nav crumbs={[{ label: "Home", href: "/" }, { label: "Teams", href: "/teams" }, { label: team }]} />

        {/* ── hero ─────────────────────────────────────────────── */}
        <section className="mb-8 border-b pb-8" style={{ borderColor: "rgba(255,255,255,0.1)" }}>
          <div className="flex items-end justify-between gap-6 flex-wrap">
            <div className="flex items-center gap-5 min-w-0">
              <Avatar name={team} src={logo} color={accent} size={104} rounded="lg" className="shrink-0" />
              <div className="min-w-0">
                <div className="text-[12px] uppercase tracking-[0.2em]" style={{ color: accent }}>
                  2026–27 Outlook · Big Ten
                </div>
                <h1
                  className="mt-1 font-(family-name:--font-oswald) font-bold uppercase leading-[0.9] tracking-[-0.02em]"
                  style={{ fontSize: "clamp(40px, 7vw, 68px)" }}
                >
                  {team}
                </h1>
                <p className="mt-2 text-sm text-gray-500">{prof.wins}-{prof.losses} in 2025–26</p>
              </div>
            </div>

            {/* projected outlook — two glance boxes, bottom-aligned to the name */}
            <div className="flex items-end gap-3">
              <div className="relative overflow-hidden rounded-xl border border-white/10 bg-white/3 px-5 py-3">
                <span className="absolute inset-x-0 top-0 h-0.75" style={{ background: accent }} />
                <div className="text-[10px] uppercase tracking-[0.16em] text-gray-500">Proj. B1G Finish</div>
                <div
                  className="mt-1.5 text-[34px] font-bold leading-none tabular-nums font-(family-name:--font-oswald)"
                  style={{ color: accent }}
                >
                  {projRank ? `#${projRank}` : "—"}
                </div>
                <div className="mt-1 text-[10px] text-gray-600">Last year: #{lastRank}</div>
              </div>

              <div className="relative overflow-hidden rounded-xl border border-white/10 bg-white/3 px-5 py-3">
                <span className="absolute inset-x-0 top-0 h-0.75" style={{ background: accent }} />
                <div className="text-[10px] uppercase tracking-[0.16em] text-gray-500">Proj. Off / Def</div>
                <div className="mt-1.5 flex items-baseline gap-2 font-(family-name:--font-oswald)">
                  <span className="text-[34px] font-bold leading-none tabular-nums">{offOut.projected.toFixed(0)}</span>
                  <span className="text-xl text-gray-700">/</span>
                  <span className="text-[34px] font-bold leading-none tabular-nums">{defOut.projected.toFixed(0)}</span>
                </div>
                <div className="mt-1 text-[10px] tabular-nums text-gray-600">
                  Last year: {offOut.current.toFixed(0)} / {defOut.current.toFixed(0)}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* projected rotation — full-width 5-spot depth chart (starters on top) */}
        <Card className="bg-gray-900/40 mb-5">
          <SectionLabel hint="starters on top · rating /100" accent={accent}>Projected depth chart</SectionLabel>
          <DepthChart rotation={proj.rotation} team={team} accent={accent} valueOf={rotationValue} />
        </Card>

        <Card className="bg-gray-900/40 mb-8">
          <SectionLabel hint="projected 2026–27 · percentile vs projected B1G" accent={accent}>
            Projected offensive identity
          </SectionLabel>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10">
            <IdentityBar
              label="Shooting (eFG%)"
              current={ident.efg.current}
              projected={ident.efg.projected}
              pct={percentile(ident.efg.projected, idPool.efg)}
              decimals={1}
            />
            <IdentityBar
              label="Ball security (TO%)"
              current={ident.to.current}
              projected={ident.to.projected}
              pct={percentile(ident.to.projected, idPool.to, false)}
              goodHigh={false}
              decimals={1}
              unit="%"
            />
            <IdentityBar
              label="Off. rebounding (OR%)"
              current={ident.oReb.current}
              projected={ident.oReb.projected}
              pct={percentile(ident.oReb.projected, idPool.oReb)}
              decimals={1}
              unit="%"
            />
            <IdentityBar
              label="Tempo"
              current={ident.tempo.current}
              projected={ident.tempo.projected}
              pct={percentile(ident.tempo.projected, idPool.tempo)}
              decimals={0}
              carried
            />
          </div>
          <p className="text-[11px] text-gray-600 mt-3 leading-relaxed">
            Projected in standard-deviation space against a league prior: the 18 B1G teams&apos; 2025–26 actuals set
            each factor&apos;s mean and spread, and a team moves off its current standing by how much its weighted
            roster signal changes — returning rotation + incoming transfers, minutes/usage-weighted, freshmen
            excluded. This keeps a depleted team near the realistic floor (≈ worst in the B1G) rather than an
            impossible value. Bars are percentile vs the projected B1G; the sub-line is the 2025–26 actual with a
            colored delta. Tempo is scheme-driven and carried forward. See{" "}
            <Link href="/models#identity" className="text-blue-400 hover:underline">methodology</Link>.
          </p>
        </Card>

      {/* roster — IN (left) vs OUT (right) */}
        <SectionLabel hint="value 0–100, projected" accent={accent}>Roster</SectionLabel>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
          {/* IN: staying + arriving */}
          <Card className="bg-gray-900/40">
            <div className="flex items-baseline gap-2 mb-4 pb-2 border-b border-gray-800">
              <h2 className="font-(family-name:--font-oswald) text-3xl font-bold uppercase tracking-wide text-green-400">In</h2>
              <span className="text-[11px] uppercase tracking-wider text-gray-600">returning · transfers · recruits</span>
            </div>
            <SubSection title="Returning Rotation" color="text-blue-400" count={returningRotation.length}>
              {returningRotation.map((p: CurrentPlayer) => (
                <PlayerRow key={p.name} name={p.name} cls={ageUpClass(p.num_class.split(" ").pop()!)} minPct={p.min_pct} team={team} right={b1gBadge(p.name)} />
              ))}
            </SubSection>
            <SubSection title="Reserves Returning" color="text-sky-600" count={returningReserves.length}>
              {returningReserves.map((p: CurrentPlayer) => (
                <PlayerRow key={p.name} name={p.name} cls={ageUpClass(p.num_class.split(" ").pop()!)} minPct={p.min_pct} tag="<30% min" team={team} right={b1gBadge(p.name)} />
              ))}
            </SubSection>
            <SubSection title="Incoming Transfers" color="text-green-400" count={transferredIn.length}>
              {transferredIn.map((p: IncomingPlayer) => (
                <PlayerRow key={p.name} name={p.name} cls={ageUpClass(p.class)} minPct={p.min_pct} tag={`From ${p.oldTeam}`} team={team} right={inBadge(p.name)} />
              ))}
            </SubSection>
            <SubSection title="2026 Recruits" color="text-purple-400" count={recruits.length}>
              {recruits.map((r: Recruit) => (
                <PlayerRow
                  key={r.name}
                  name={r.name}
                  cls={r.pos}
                  minPct=""
                  tag={Number.isFinite(r.rank) ? `#${r.rank} 247` : "Unranked"}
                  team={team}
                  right={badge(recruitValue(r).value)}
                />
              ))}
            </SubSection>
          </Card>

          {/* OUT: departures */}
          <Card className="bg-gray-900/40">
            <div className="flex items-baseline gap-2 mb-4 pb-2 border-b border-gray-800">
              <h2 className="font-(family-name:--font-oswald) text-3xl font-bold uppercase tracking-wide text-red-400">Out</h2>
              <span className="text-[11px] uppercase tracking-wider text-gray-600">transfers · draft · graduated</span>
            </div>
            <SubSection title="Transferred Out" color="text-red-400" count={transfersOutShown.length}>
              {transfersOutShown.map((p: OutgoingPlayer) => (
                <PlayerRow key={p.name} name={p.name} cls={ageUpClass(p.class)} minPct={p.min_pct} tag={`To ${p.newTeam}`} team={team} right={b1gBadge(p.name)} />
              ))}
            </SubSection>
            <SubSection title="Declared for Draft" color="text-orange-400" count={draftDeclared.length}>
              {draftDeclared.map((p: CurrentPlayer) => (
                <PlayerRow key={p.name} name={p.name} cls={ageUpClass(p.num_class.split(" ").pop()!)} minPct={p.min_pct} tag="NBA Draft" team={team} right={b1gBadge(p.name)} />
              ))}
            </SubSection>
            <SubSection title="Graduated / Out of Eligibility" color="text-yellow-400" count={graduated.length}>
              {graduated.map((p: CurrentPlayer) => (
                <PlayerRow key={p.name} name={p.name} cls="Sr" minPct={p.min_pct} team={team} right={b1gBadge(p.name)} />
              ))}
            </SubSection>
          </Card>
        </div>

        {/* scouting report — how to defend the returning rotation + incoming class */}
        {(scoutCards.length > 0 || recruitScoutCards.length > 0) && (
          <section className="mt-8">
            <SectionLabel hint="returning rotation, transfers & freshmen" accent={accent}>
              Scouting report — how to defend them
            </SectionLabel>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {scoutCards.map((card) => (
                <ScoutCard key={`${card.kind}-${card.slug}`} card={card} team={team} />
              ))}
              {recruitScoutCards.map((card) => (
                <RecruitScoutCard key={card.url} card={card} accent={accent} team={team} />
              ))}
            </div>
            <p className="text-[11px] text-gray-600 mt-3 leading-relaxed">
              A defensive game plan for everyone you&apos;ll face — returning rotation (box-score rates), incoming
              transfers (their old-school line), and freshmen (read from their 247Sports evaluation; fewer hard numbers
              exist this early, so those reads are sparse). Same shorthand throughout:{" "}
              <span className="text-red-400">respect it</span>, <span className="text-green-400">exploit it</span>,{" "}
              <span className="text-blue-400">coverage</span> — covering 3-point shooting, drive containment,
              box-outs, and ball pressure. See{" "}
              <Link href="/models#scout" className="text-blue-400 hover:underline">methodology</Link>.
            </p>
          </section>
        )}
      </div>
    </main>
  );
}
