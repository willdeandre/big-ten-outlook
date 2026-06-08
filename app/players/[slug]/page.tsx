import Link from "next/link";
import { notFound } from "next/navigation";
import { toSlug, loadRecruits, ageUpClass, type Recruit } from "@/lib/data";
import { loadAllPlayers, getPlayer, percentile, nameSlug, type PlayerStat } from "@/lib/stats";
import { loadIncomingWithBpm, recruitBpm, formatHeight, type IncomingDetailed } from "@/lib/models";
import { transferValue, recruitValueFromRank } from "@/lib/value";
import { recruitProfile } from "@/lib/recruit-scout";
import { Nav, Card, SectionLabel, StatTile, MetaCell, PctBar, ShotZone, Pill } from "@/components/ui";
import { HeroHeadshot } from "@/components/HeroHeadshot";
import { Avatar } from "@/components/Avatar";
import { playerHeadshotUrl, teamLogoUrl, teamColor, accentColor } from "@/lib/assets";

export function generateStaticParams() {
  // Union of everyone with a page: returning B1G players (richest data, win collisions),
  // then incoming transfers, then 2026 recruits.
  const seen = new Set<string>();
  const out: { slug: string }[] = [];
  const add = (slug: string) => {
    if (slug && !seen.has(slug)) (seen.add(slug), out.push({ slug }));
  };
  loadAllPlayers().forEach((p) => add(p.slug));
  loadIncomingWithBpm().forEach((t) => add(nameSlug(t.name)));
  loadRecruits().forEach((r) => add(nameSlug(r.name)));
  return out;
}

function ordinal(pct: number): string {
  const v = Math.round(pct * 100);
  const s =
    v % 100 >= 11 && v % 100 <= 13 ? "th" : v % 10 === 1 ? "st" : v % 10 === 2 ? "nd" : v % 10 === 3 ? "rd" : "th";
  return `${v}${s}`;
}

export default async function PlayerPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  const p = getPlayer(slug);
  if (p) return <B1GPlayerView p={p} />;

  const t = loadIncomingWithBpm().find((x) => nameSlug(x.name) === slug);
  if (t) return <TransferView t={t} />;

  const r = loadRecruits().find((x) => nameSlug(x.name) === slug);
  if (r) return <RecruitView r={r} />;

  notFound();
}

// ════════════════════════════════════════════════════════════════════════════
// Returning Big Ten player — full box-score page
// ════════════════════════════════════════════════════════════════════════════
function B1GPlayerView({ p }: { p: PlayerStat }) {
  // league pools for percentile context
  const all = loadAllPlayers().filter((x) => x.minPct >= 15);
  const pool = (sel: (x: (typeof all)[number]) => number) => all.map(sel);

  const maxAtt = Math.max(p.dunk.att, p.close2.att, p.far2.att, p.threeP.att, 1);

  const accent = accentColor(p.team);
  const fill = teamColor(p.team) ?? accent;
  const logo = teamLogoUrl(p.team);
  const headshot = playerHeadshotUrl(p.name);

  const parts = p.name.split(" ");
  const firstName = parts[0];
  const lastName = parts.slice(1).join(" ");

  const bpmPct = percentile(p.bpm, pool((x) => x.bpm));
  const usgPct = percentile(p.usg, pool((x) => x.usg));

  return (
    <main className="min-h-screen bg-[#050505] text-white overflow-x-hidden">
      <div className="mx-auto max-w-5xl px-6 py-10">
        <Nav
          crumbs={[
            { label: "Home", href: "/" },
            { label: "Players", href: "/players" },
            { label: p.name },
          ]}
        />

        {/* ── hero ───────────────────────────────────────────── */}
        <section className="mb-10 border-b pb-10" style={{ borderColor: "rgba(255,255,255,0.1)" }}>
          <div className="grid gap-7 sm:grid-cols-[210px_1fr] md:grid-cols-[230px_1fr_140px] md:gap-9 items-start">
            {/* headshot */}
            <div className="relative pb-5">
              <HeroHeadshot
                name={p.name}
                src={headshot}
                logo={logo}
                bg={fill}
                accent={accent}
                className="h-65 md:h-75"
              />
            </div>

            {/* name + meta */}
            <div>
              <div className="text-[12px] uppercase tracking-[0.2em]" style={{ color: accent }}>
                <Link href={`/teams/${toSlug(p.team)}`} className="hover:underline">
                  {p.team}
                </Link>
                <span className="text-gray-600"> · Big Ten</span>
              </div>
              <h1
                className="mt-2 font-(family-name:--font-oswald) font-bold uppercase leading-[0.85] tracking-[-0.02em]"
                style={{ fontSize: "clamp(44px, 8vw, 76px)" }}
              >
                {firstName}
                {lastName && (
                  <>
                    <br />
                    <span style={{ color: accent }}>{lastName}</span>
                  </>
                )}
              </h1>

              <div className="mt-6 grid grid-cols-4 gap-3">
                <MetaCell label="Height" value={formatHeight(p.height)} accent={accent} />
                <MetaCell label="Class" value={p.cls ? ageUpClass(p.cls) : "—"} accent={accent} />
                <MetaCell label="Jersey" value={p.number ? `#${p.number}` : "—"} accent={accent} />
                <MetaCell label="Min %" value={`${p.minPct.toFixed(0)}`} accent={accent} />
              </div>
            </div>

            {/* team logo */}
            <Link
              href={`/teams/${toSlug(p.team)}`}
              className="hidden md:flex flex-col items-center gap-3 justify-self-end transition-opacity hover:opacity-80"
            >
              <Avatar name={p.team} src={logo} color={accent} size={120} rounded="lg" />
              <span className="text-center text-[11px] uppercase tracking-[0.15em] text-gray-500">{p.team}</span>
            </Link>
          </div>
        </section>

        {/* ── headline metrics ───────────────────────────────── */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-10">
          <StatTile label="BPM" value={p.bpm.toFixed(1)} sub={`${ordinal(bpmPct)} pct`} accent={accent} />
          <StatTile label="Usage" value={`${p.usg.toFixed(1)}%`} sub={`${ordinal(usgPct)} pct`} accent={accent} />
          <StatTile label="TS%" value={p.ts.toFixed(1)} sub="true shooting" accent={accent} />
          <StatTile label="PRPG!" value={p.prpg.toFixed(1)} sub="pts responsible" accent={accent} />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-8">
          {/* shot profile */}
          <Card className="bg-gray-900/40">
            <SectionLabel hint="bar width = volume" accent={accent}>
              Shot Profile
            </SectionLabel>
            <div className="space-y-2">
              <ShotZone label="Dunks" made={p.dunk.made} att={p.dunk.att} maxAtt={maxAtt} benchmark={0.9} />
              <ShotZone label="Close 2" made={p.close2.made} att={p.close2.att} maxAtt={maxAtt} benchmark={0.55} />
              <ShotZone label="Far 2" made={p.far2.made} att={p.far2.att} maxAtt={maxAtt} benchmark={0.36} />
              <ShotZone label="Three" made={p.threeP.made} att={p.threeP.att} maxAtt={maxAtt} benchmark={0.345} />
              <ShotZone label="Free throw" made={p.ft.made} att={p.ft.att} maxAtt={maxAtt} benchmark={0.72} />
            </div>
            <p className="text-[11px] text-gray-600 mt-3">
              Color = efficiency vs a league benchmark for that zone (green good, red poor).
            </p>
          </Card>

          {/* advanced profile */}
          <Card className="bg-gray-900/40">
            <SectionLabel hint="percentile vs B1G rotation" accent={accent}>
              Skill Profile
            </SectionLabel>
            <div className="space-y-2.5">
              <PctBar label="Scoring (OBPM)" pct={percentile(p.obpm, pool((x) => x.obpm))} value={p.obpm.toFixed(1)} />
              <PctBar label="Defense (DBPM)" pct={percentile(p.dbpm, pool((x) => x.dbpm))} value={p.dbpm.toFixed(1)} />
              <PctBar label="Playmaking (Ast%)" pct={percentile(p.astPct, pool((x) => x.astPct))} value={`${p.astPct.toFixed(0)}`} />
              <PctBar label="Off. reb (OR%)" pct={percentile(p.orPct, pool((x) => x.orPct))} value={`${p.orPct.toFixed(0)}`} />
              <PctBar label="Def. reb (DR%)" pct={percentile(p.drPct, pool((x) => x.drPct))} value={`${p.drPct.toFixed(0)}`} />
              <PctBar label="Steals (Stl%)" pct={percentile(p.stlPct, pool((x) => x.stlPct))} value={`${p.stlPct.toFixed(1)}`} />
              <PctBar label="Ball security" pct={percentile(p.toPct, pool((x) => x.toPct), false)} value={`${p.toPct.toFixed(0)}% TO`} />
            </div>
          </Card>
        </div>
      </div>
    </main>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// Incoming transfer — old-school line + competition translation
// ════════════════════════════════════════════════════════════════════════════
function TransferView({ t }: { t: IncomingDetailed }) {
  const tv = transferValue(t); // { value, obpm, dbpm, bpm, translated } — translated to B1G level

  const all = loadAllPlayers().filter((x) => x.minPct >= 15);
  const pool = (sel: (x: (typeof all)[number]) => number) => all.map(sel);

  const accent = accentColor(t.newTeam);
  const fill = teamColor(t.newTeam) ?? accent;
  const logo = teamLogoUrl(t.newTeam);
  const headshot = playerHeadshotUrl(t.name);

  const parts = t.name.split(" ");
  const firstName = parts[0];
  const lastName = parts.slice(1).join(" ");

  return (
    <main className="min-h-screen bg-[#050505] text-white overflow-x-hidden">
      <div className="mx-auto max-w-5xl px-6 py-10">
        <Nav
          crumbs={[
            { label: "Home", href: "/" },
            { label: "Players", href: "/players" },
            { label: t.name },
          ]}
        />

        {/* ── hero ───────────────────────────────────────────── */}
        <section className="mb-10 border-b pb-10" style={{ borderColor: "rgba(255,255,255,0.1)" }}>
          <div className="grid gap-7 sm:grid-cols-[210px_1fr] md:grid-cols-[230px_1fr_140px] md:gap-9 items-start">
            <div className="relative pb-5">
              <HeroHeadshot name={t.name} src={headshot} logo={logo} bg={fill} accent={accent} className="h-65 md:h-75" />
              <span
                className="absolute bottom-0 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-3 py-1 text-[10px] uppercase tracking-[0.15em]"
                style={{ background: "#050505", border: `1px solid ${accent}`, color: accent }}
              >
                Transfer In
              </span>
            </div>

            <div>
              <div className="text-[12px] uppercase tracking-[0.2em]" style={{ color: accent }}>
                <Link href={`/teams/${toSlug(t.newTeam)}`} className="hover:underline">
                  {t.newTeam}
                </Link>
                <span className="text-gray-600"> · ← {t.oldTeam || "transfer"}</span>
              </div>
              <h1
                className="mt-2 font-(family-name:--font-oswald) font-bold uppercase leading-[0.85] tracking-[-0.02em]"
                style={{ fontSize: "clamp(44px, 8vw, 76px)" }}
              >
                {firstName}
                {lastName && (
                  <>
                    <br />
                    <span style={{ color: accent }}>{lastName}</span>
                  </>
                )}
              </h1>

              <div className="mt-6 grid grid-cols-4 gap-3">
                <MetaCell label="Height" value={formatHeight(t.height)} accent={accent} />
                <MetaCell label="Class" value={t.cls ? ageUpClass(t.cls) : "—"} accent={accent} />
                <MetaCell label="From" value={t.oldTeam || "—"} accent={accent} />
                <MetaCell label="Min %" value={Number.isFinite(t.minPct) ? `${t.minPct.toFixed(0)}` : "—"} accent={accent} />
              </div>
            </div>

            <Link
              href={`/teams/${toSlug(t.newTeam)}`}
              className="hidden md:flex flex-col items-center gap-3 justify-self-end transition-opacity hover:opacity-80"
            >
              <Avatar name={t.newTeam} src={logo} color={accent} size={120} rounded="lg" />
              <span className="text-center text-[11px] uppercase tracking-[0.15em] text-gray-500">{t.newTeam}</span>
            </Link>
          </div>
        </section>

        {/* ── headline metrics ───────────────────────────────── */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-10">
          <StatTile label="Value" value={`${tv.value}`} sub="projected, 0–100" accent={accent} />
          <StatTile label="Proj BPM" value={tv.bpm.toFixed(1)} sub="translated to B1G" accent={accent} />
          <StatTile label="Usage" value={`${t.usg.toFixed(1)}%`} sub="at old school" accent={accent} />
          <StatTile label="TS%" value={t.ts.toFixed(1)} sub="true shooting" accent={accent} />
        </div>

        {/* ── competition translation (the §4 model in action) ── */}
        <Card className="bg-gray-900/40 mb-8">
          <SectionLabel hint="Model 4 · old-school → Big Ten" accent={accent}>
            Competition Translation
          </SectionLabel>
          {tv.translated ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-4 items-center">
                <div>
                  <div className="text-[11px] uppercase tracking-[0.15em] text-gray-500 mb-2">
                    At {t.oldTeam}
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <StatTile label="OBPM" value={t.obpm.toFixed(1)} />
                    <StatTile label="DBPM" value={t.dbpm.toFixed(1)} />
                    <StatTile label="BPM" value={t.bpm.toFixed(1)} />
                  </div>
                </div>
                <div className="text-3xl text-gray-600 text-center hidden sm:block">→</div>
                <div>
                  <div className="text-[11px] uppercase tracking-[0.15em] mb-2" style={{ color: accent }}>
                    Projected in the Big Ten
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <StatTile label="OBPM" value={tv.obpm.toFixed(1)} accent={accent} />
                    <StatTile label="DBPM" value={tv.dbpm.toFixed(1)} accent={accent} />
                    <StatTile label="BPM" value={tv.bpm.toFixed(1)} accent={accent} />
                  </div>
                </div>
              </div>
              <p className="text-xs text-gray-500 max-w-2xl leading-relaxed mt-4">
                {firstName}&apos;s box production is discounted toward Big Ten level by the strength of the
                schedule {t.oldTeam} faced — offense vs the defenses they saw, defense vs the offenses — using a
                small empirically-fit coefficient (<span className="font-mono text-gray-400">k = 0.10</span>). The
                adjusted BPM then maps onto the one 0–100 value scale, landing him at{" "}
                <span style={{ color: accent }}>{tv.value}</span>.
              </p>
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <StatTile label="OBPM" value={t.obpm.toFixed(1)} accent={accent} />
                <StatTile label="DBPM" value={t.dbpm.toFixed(1)} accent={accent} />
                <StatTile label="BPM" value={t.bpm.toFixed(1)} accent={accent} />
                <StatTile label="Value" value={`${tv.value}`} accent={accent} sub="0–100" />
              </div>
              <p className="text-xs text-gray-500 max-w-2xl leading-relaxed mt-4">
                No competition adjustment applied — {t.oldTeam || "his old team"} is either in the Big Ten or
                unrated in T-Rank, so his line is taken at face value before mapping to the 0–100 scale.
              </p>
            </>
          )}
        </Card>

        {/* ── profiles ───────────────────────────────────────── */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-8">
          <Card className="bg-gray-900/40">
            <SectionLabel hint="percentile vs B1G rotation" accent={accent}>
              Projected Skill Profile
            </SectionLabel>
            <div className="space-y-2.5">
              <PctBar label="Scoring (OBPM)" pct={percentile(tv.obpm, pool((x) => x.obpm))} value={tv.obpm.toFixed(1)} />
              <PctBar label="Defense (DBPM)" pct={percentile(tv.dbpm, pool((x) => x.dbpm))} value={tv.dbpm.toFixed(1)} />
              <PctBar label="Playmaking (Ast%)" pct={percentile(t.astPct, pool((x) => x.astPct))} value={`${t.astPct.toFixed(0)}`} />
              <PctBar label="Off. reb (OR%)" pct={percentile(t.orPct, pool((x) => x.orPct))} value={`${t.orPct.toFixed(0)}`} />
              <PctBar label="Def. reb (DR%)" pct={percentile(t.drPct, pool((x) => x.drPct))} value={`${t.drPct.toFixed(0)}`} />
              <PctBar label="Steals (Stl%)" pct={percentile(t.stlPct, pool((x) => x.stlPct))} value={`${t.stlPct.toFixed(1)}`} />
              <PctBar label="Blocks (Blk%)" pct={percentile(t.blkPct, pool((x) => x.blkPct))} value={`${t.blkPct.toFixed(1)}`} />
              <PctBar label="Ball security" pct={percentile(t.toPct, pool((x) => x.toPct), false)} value={`${t.toPct.toFixed(0)}% TO`} />
            </div>
            <p className="text-[11px] text-gray-600 mt-3">
              BPM bars use the Big-Ten-translated projection; rate stats are the old-school rates.
            </p>
          </Card>

          <Card className="bg-gray-900/40">
            <SectionLabel hint="last season, old school" accent={accent}>
              Old-School Line
            </SectionLabel>
            <div className="grid grid-cols-2 gap-3">
              <StatTile label="PRPG!" value={Number.isFinite(t.prpg) ? t.prpg.toFixed(1) : "—"} sub="pts responsible" />
              <StatTile label="BPM" value={t.bpm.toFixed(1)} sub={`at ${t.oldTeam || "old school"}`} />
              <StatTile label="eFG%" value={Number.isFinite(t.efg) ? t.efg.toFixed(1) : "—"} sub="effective FG" />
              <StatTile label="FTR" value={Number.isFinite(t.ftr) ? t.ftr.toFixed(0) : "—"} sub="FTA / FGA" />
              <StatTile label="Min %" value={Number.isFinite(t.minPct) ? t.minPct.toFixed(0) : "—"} sub="of team minutes" />
              <StatTile label="Usage" value={`${t.usg.toFixed(1)}%`} sub="possessions used" />
            </div>
            <p className="text-[11px] text-gray-600 mt-3">
              From <span className="font-mono">transfers/incomingPlayers.csv</span> (BartTorvik). No 2026 box score exists
              yet — this is his most recent season before transferring.
            </p>
          </Card>
        </div>
      </div>
    </main>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// 2026 recruit — projected via the fitted freshman prior
// ════════════════════════════════════════════════════════════════════════════
function RecruitView({ r }: { r: Recruit }) {
  const ranked = Number.isFinite(r.rank);
  const bpm = recruitBpm(r.rank);
  const value = recruitValueFromRank(r.rank);
  const profile = recruitProfile(r.name); // 247 bio + scouting tips, if we scraped him

  const accent = accentColor(r.college);
  const fill = teamColor(r.college) ?? accent;
  const logo = teamLogoUrl(r.college);
  const headshot = playerHeadshotUrl(r.name);

  const parts = r.name.split(" ");
  const firstName = parts[0];
  const lastName = parts.slice(1).join(" ");

  // a few anchor points on the same fitted curve, for context
  const anchors = [1, 10, 50, 100].map((rank) => ({ rank, value: recruitValueFromRank(rank) }));

  return (
    <main className="min-h-screen bg-[#050505] text-white overflow-x-hidden">
      <div className="mx-auto max-w-5xl px-6 py-10">
        <Nav
          crumbs={[
            { label: "Home", href: "/" },
            { label: "Players", href: "/players" },
            { label: r.name },
          ]}
        />

        {/* ── hero ───────────────────────────────────────────── */}
        <section className="mb-10 border-b pb-10" style={{ borderColor: "rgba(255,255,255,0.1)" }}>
          <div className="grid gap-7 sm:grid-cols-[210px_1fr] md:grid-cols-[230px_1fr_140px] md:gap-9 items-start">
            <div className="relative pb-5">
              <HeroHeadshot name={r.name} src={headshot} logo={logo} bg={fill} accent={accent} className="h-65 md:h-75" />
              <span
                className="absolute bottom-0 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-3 py-1 text-[10px] uppercase tracking-[0.15em]"
                style={{ background: "#050505", border: `1px solid ${accent}`, color: accent }}
              >
                2026 Recruit
              </span>
            </div>

            <div>
              <div className="text-[12px] uppercase tracking-[0.2em]" style={{ color: accent }}>
                <Link href={`/teams/${toSlug(r.college)}`} className="hover:underline">
                  {r.college}
                </Link>
                <span className="text-gray-600"> · {ranked ? `#${r.rank} national` : "unranked"}</span>
              </div>
              <h1
                className="mt-2 font-(family-name:--font-oswald) font-bold uppercase leading-[0.85] tracking-[-0.02em]"
                style={{ fontSize: "clamp(44px, 8vw, 76px)" }}
              >
                {firstName}
                {lastName && (
                  <>
                    <br />
                    <span style={{ color: accent }}>{lastName}</span>
                  </>
                )}
              </h1>

              <div className="mt-6 grid grid-cols-4 gap-3">
                <MetaCell label="Height" value={formatHeight(r.height)} accent={accent} />
                <MetaCell label="Position" value={r.pos || "—"} accent={accent} />
                <MetaCell label="Rank" value={ranked ? `#${r.rank}` : "NR"} accent={accent} />
                <MetaCell label="Hometown" value={r.city || "—"} accent={accent} />
              </div>
            </div>

            <Link
              href={`/teams/${toSlug(r.college)}`}
              className="hidden md:flex flex-col items-center gap-3 justify-self-end transition-opacity hover:opacity-80"
            >
              <Avatar name={r.college} src={logo} color={accent} size={120} rounded="lg" />
              <span className="text-center text-[11px] uppercase tracking-[0.15em] text-gray-500">{r.college}</span>
            </Link>
          </div>
        </section>

        {/* ── headline metrics ───────────────────────────────── */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-10">
          <StatTile label="Value" value={`${value}`} sub="projected, 0–100" accent={accent} />
          <StatTile label="Proj BPM" value={bpm.toFixed(1)} sub="freshman year" accent={accent} />
          <StatTile label="Nat'l Rank" value={ranked ? `#${r.rank}` : "NR"} sub="247 composite" accent={accent} />
          <StatTile label="247 Rating" value={r.rating247 || "—"} sub="composite grade" accent={accent} />
        </div>

        {/* ── recruit prior (the §3 model in action) ─────────── */}
        <Card className="bg-gray-900/40 mb-8">
          <SectionLabel hint="Model 3 · rank → freshman BPM → value" accent={accent}>
            Recruit Prior
          </SectionLabel>
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr_auto_1fr] gap-4 items-center">
            <StatTile label="National Rank" value={ranked ? `#${r.rank}` : "Unranked"} />
            <div className="text-3xl text-gray-600 text-center hidden sm:block">→</div>
            <StatTile label="Proj Freshman BPM" value={bpm.toFixed(1)} accent={accent} />
            <div className="text-3xl text-gray-600 text-center hidden sm:block">→</div>
            <StatTile label="Value (0–100)" value={`${value}`} accent={accent} />
          </div>
          <p className="text-xs text-gray-500 max-w-2xl leading-relaxed mt-4">
            With no college box score yet, {firstName}&apos;s impact is a prior fitted on ~840 real
            freshman seasons (recruiting rank → freshman BPM, <span className="font-mono text-gray-400">8.24 − 1.70·ln(rank)</span>),
            then mapped onto the same 0–100 scale every other player uses. It predicts the{" "}
            <span className="text-gray-300">expected</span> freshman — the average outcome at this rank — not a
            guarantee; rank explains ~60% of the variance in average freshman production.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            {anchors.map((a) => (
              <div
                key={a.rank}
                className="text-center rounded px-3 py-2 border"
                style={{
                  borderColor: a.rank === r.rank ? accent : "rgba(255,255,255,0.1)",
                  background: "rgba(255,255,255,0.02)",
                }}
              >
                <div className="text-[10px] uppercase tracking-[0.15em] text-gray-500">#{a.rank}</div>
                <div className="text-sm tabular-nums font-medium">{a.value}</div>
              </div>
            ))}
            <div className="text-center rounded px-3 py-2 border" style={{ borderColor: accent, background: "rgba(255,255,255,0.04)" }}>
              <div className="text-[10px] uppercase tracking-[0.15em]" style={{ color: accent }}>
                {ranked ? `#${r.rank}` : "NR"}
              </div>
              <div className="text-sm tabular-nums font-bold" style={{ color: accent }}>{value}</div>
            </div>
          </div>
        </Card>

        {/* ── 247Sports scouting report (the scraped evaluation) ─────────── */}
        {profile && (
          <Card className="bg-gray-900/40 mb-8">
            <SectionLabel hint="from 247Sports — the source has the most detail" accent={accent}>
              Scouting Report
            </SectionLabel>
            {profile.tips.length > 0 && (
              <div className="flex flex-wrap gap-x-4 gap-y-2 mb-4">
                {profile.tips.map((t) => (
                  <span key={t.kind} className="inline-flex items-center gap-2">
                    <Pill tone={t.tone}>{t.label}</Pill>
                    <span className="text-[11px] text-gray-400">{t.note}</span>
                  </span>
                ))}
              </div>
            )}
            {profile.bio ? (
              <p className="text-sm text-gray-300 leading-relaxed">{profile.bio}</p>
            ) : (
              <p className="text-sm text-gray-500">No written evaluation yet on 247Sports.</p>
            )}
            <div className="mt-4 flex items-center gap-3 text-[11px] text-gray-500">
              {profile.evaluator && profile.evaluated && (
                <span>
                  {profile.evaluator} · evaluated {profile.evaluated}
                </span>
              )}
              <a
                href={profile.url}
                target="_blank"
                rel="noopener noreferrer"
                className="ml-auto font-medium hover:underline"
                style={{ color: accent }}
              >
                View full profile on 247Sports →
              </a>
            </div>
          </Card>
        )}
      </div>
    </main>
  );
}
