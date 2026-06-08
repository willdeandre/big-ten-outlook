import { BIG10_TEAMS, buildRoster, toSlug } from "@/lib/data";
import { projectedOffense, projectedDefense } from "@/lib/models";
import { teamLogoUrl, accentColor } from "@/lib/assets";
import { Avatar } from "@/components/Avatar";
import { Nav } from "@/components/ui";
import Link from "next/link";

const signed = (n: number) => (n >= 0 ? "+" : "") + n.toFixed(1);

export default function TeamsPage() {
  // Net rating = Adj O − Adj D. Rank the league by its PROJECTED net rating so the
  // headline metric and the rank badge always agree.
  const teams = BIG10_TEAMS.map((team) => {
    const off = projectedOffense(team);
    const def = projectedDefense(team);
    const { transferredIn, transferredOut, graduated, recruits } = buildRoster(team);
    return {
      team,
      slug: toSlug(team),
      projOff: off.projected,
      projDef: def.projected,
      prevNet: off.current - def.current,
      projNet: off.projected - def.projected,
      incoming: transferredIn.length + recruits.length,
      outgoing: transferredOut.length + graduated.length,
    };
  }).sort((a, b) => b.projNet - a.projNet);

  return (
    <main className="min-h-screen bg-gray-950 text-white">
      <div className="max-w-6xl mx-auto p-8">
      <Nav crumbs={[{ label: "Home", href: "/" }, { label: "Teams" }]} />
      <h1 className="text-3xl font-bold mb-1 font-(family-name:--font-oswald)">Big Ten Teams</h1>
      <p className="text-gray-400 mb-8 text-sm">
        2026–27 projections, ranked by projected net rating
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {teams.map((t, i) => {
          const accent = accentColor(t.team);
          const delta = t.projNet - t.prevNet;
          const up = delta >= 0;

          return (
            <Link
              key={t.team}
              href={`/teams/${t.slug}`}
              className="group relative overflow-hidden rounded-xl border border-gray-800 bg-gray-900/60 p-5 transition-colors hover:border-gray-600"
            >
              {/* team-color accent rail */}
              <span className="absolute inset-y-0 left-0 w-1" style={{ background: accent }} />

              {/* header: rank · logo · name */}
              <div className="flex items-center gap-3 mb-4">
                <span className="w-5 shrink-0 text-right text-sm font-semibold tabular-nums text-gray-500 font-(family-name:--font-oswald)">
                  {i + 1}
                </span>
                <Avatar
                  name={t.team}
                  src={teamLogoUrl(t.team)}
                  color={accent}
                  size={40}
                  rounded="lg"
                />
                <p className="font-semibold leading-tight truncate">{t.team}</p>
              </div>

              {/* hero metric: projected net rating, with a delta pill + last-year sub */}
              <div className="rounded-lg border border-gray-800 bg-gray-950/60 p-3 mb-3">
                <div className="flex items-center justify-between mb-0.5">
                  <span className="text-[10px] uppercase tracking-wider text-gray-500">
                    Proj. net rating
                  </span>
                  <span
                    className="text-[11px] font-semibold tabular-nums rounded px-1.5 py-0.5"
                    style={{
                      color: up ? "#34d399" : "#fb7185",
                      background: up ? "#34d39920" : "#fb718520",
                    }}
                  >
                    {up ? "▲" : "▼"} {signed(delta)}
                  </span>
                </div>
                <div className="flex items-baseline gap-2 font-(family-name:--font-oswald)">
                  <span className="text-2xl font-semibold tabular-nums">{signed(t.projNet)}</span>
                  <span className="text-[11px] text-gray-600 tabular-nums">
                    was {signed(t.prevNet)}
                  </span>
                </div>
              </div>

              {/* off / def split as two tidy tiles */}
              <div className="grid grid-cols-2 gap-2 mb-3">
                <div className="rounded-lg border border-gray-800 bg-gray-950/40 px-3 py-2">
                  <div className="text-[10px] uppercase tracking-wider text-gray-500">Off</div>
                  <div className="text-sm font-semibold tabular-nums">{t.projOff.toFixed(1)}</div>
                </div>
                <div className="rounded-lg border border-gray-800 bg-gray-950/40 px-3 py-2">
                  <div className="text-[10px] uppercase tracking-wider text-gray-500">Def</div>
                  <div className="text-sm font-semibold tabular-nums">{t.projDef.toFixed(1)}</div>
                </div>
              </div>

              {/* roster churn pills */}
              <div className="flex items-center gap-2 text-[11px]">
                <span className="rounded-full bg-emerald-500/15 text-emerald-400 px-2 py-0.5 font-medium tabular-nums">
                  ▲ {t.incoming} in
                </span>
                <span className="rounded-full bg-rose-500/15 text-rose-400 px-2 py-0.5 font-medium tabular-nums">
                  ▼ {t.outgoing} out
                </span>
                <span className="ml-auto text-gray-600 transition-colors group-hover:text-gray-300">
                  Roster →
                </span>
              </div>
            </Link>
          );
        })}
      </div>
      </div>
    </main>
  );
}
