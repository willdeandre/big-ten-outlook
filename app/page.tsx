import Link from "next/link";
import { projectLeague } from "@/lib/models";
import { teamLogoUrl, accentColor } from "@/lib/assets";
import { Avatar } from "@/components/Avatar";

// Illinois Fighting Illini palette.
const ILLINI_ORANGE = "#E84A27";
const ILLINI_NAVY = "#13294B";

const sections = [
  {
    href: "/teams",
    label: "Teams",
    description: "Roster projections, four-factor identity, and projected rotations.",
    flagship: true,
    wide: true,
  },
  {
    href: "/players",
    label: "Players",
    description: "Advanced stats, shot profiles, and projected 0–100 value.",
  },
  {
    href: "/rankings",
    label: "Offseason Rankings",
    description: "Recruiting, transfer, and composite hauls on one 0–100 scale.",
  },
  {
    href: "/models",
    label: "Models & Methodology",
    description: "The four fitted models behind every number, the math, and the sources.",
    wide: true,
  },
];

export default function Home() {
  const standings = projectLeague();

  return (
    <main className="min-h-screen bg-gray-950 text-white">
      {/* Illini hero band */}
      <div
        className="border-b border-white/10"
        style={{
          background: `linear-gradient(120deg, ${ILLINI_NAVY} 0%, #0a0a0a 60%, #0a0a0a 100%)`,
        }}
      >
        <div className="max-w-5xl mx-auto px-5 sm:px-8 py-8 sm:py-10">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-10 lg:items-center">
            {/* identity */}
            <div>
              <div
                className="mb-3 text-xs font-semibold uppercase tracking-[0.25em]"
                style={{ color: ILLINI_ORANGE }}
              >
                2026-27
              </div>
              <h1 className="text-5xl sm:text-6xl font-bold tracking-tight font-(family-name:--font-oswald)">
                B1G Outlook
              </h1>
              <div
                className="mt-3 h-1 w-24 rounded-full"
                style={{ background: ILLINI_ORANGE }}
              />
            </div>

            {/* problem / solution / data */}
            <div className="space-y-3.5">
              <div>
                <div
                  className="mb-0.5 text-[10px] font-semibold uppercase tracking-[0.2em]"
                  style={{ color: ILLINI_ORANGE }}
                >
                  Problem
                </div>
                <p className="text-sm text-gray-300/90 leading-relaxed">
                  The transfer portal has turned the offseason into a mess. Rosters churn so
                  fast that predicting opponent rosters and impact players is difficult.
                  And in building your own roster, the harder question is where to even look:
                  should Illinois spend its effort chasing recruits or transfers?
                </p>
              </div>
              <div>
                <div
                  className="mb-0.5 text-[10px] font-semibold uppercase tracking-[0.2em]"
                  style={{ color: ILLINI_ORANGE }}
                >
                  Solution
                </div>
                <p className="text-sm text-gray-300/90 leading-relaxed">
                  This project runs thousands of historical player-seasons through valuation models
                  to predict the Big Ten landscape for 2026–27. It charts every roster's incoming and
                  outgoing players and projects who will actually contribute for each program. A
                  simple deterministic algorithm also generates barebones scouting reports on how to
                  guard every player in the conference.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-5 sm:px-8 py-10">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-10">
          {sections.map((s, i) => (
            <Link
              key={s.href}
              href={s.href}
              className={`group relative overflow-hidden rounded-xl border bg-gray-900/60 p-6 transition-all ${
                s.wide
                  ? "lg:col-span-2 border-white/10 hover:border-[#E84A27]"
                  : "border-gray-800 hover:border-[#E84A27]/70"
              }`}
            >
              {/* accent rule that fills in on hover */}
              <span
                className="absolute inset-x-0 top-0 h-0.5 origin-left scale-x-0 transition-transform duration-300 group-hover:scale-x-100"
                style={{ background: ILLINI_ORANGE }}
              />
              <div className="flex items-start gap-4">
                {/* condensed index as the visual anchor in place of an icon */}
                <span
                  className="select-none text-2xl font-semibold tabular-nums leading-none text-gray-700 transition-colors group-hover:text-[#E84A27] font-(family-name:--font-oswald)"
                >
                  {String(i + 1).padStart(2, "0")}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-semibold">{s.label}</h2>
                    {s.flagship && (
                      <span
                        className="text-[10px] uppercase tracking-wider rounded px-1.5 py-0.5 border"
                        style={{ color: ILLINI_ORANGE, borderColor: `${ILLINI_ORANGE}80` }}
                      >
                        flagship
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-gray-400">{s.description}</p>
                </div>
                {/* arrow slides in on hover */}
                <span
                  className="shrink-0 translate-x-1 text-lg text-gray-600 opacity-0 transition-all duration-300 group-hover:translate-x-0 group-hover:text-[#E84A27] group-hover:opacity-100"
                  aria-hidden
                >
                  →
                </span>
              </div>
            </Link>
          ))}
        </div>

        {/* projected league finish — every team, ranked, no numbers */}
        <div className="rounded-xl border border-gray-800 bg-gray-900/60 p-6">
          <h3 className="mb-5 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-gray-200">
            <span
              className="inline-block h-3 w-1 rounded-sm"
              style={{ background: ILLINI_ORANGE }}
            />
            Projected 2026–27 Big Ten standings
          </h3>
          <ol className="grid grid-cols-1 gap-x-8 sm:grid-cols-2">
            {standings.map((t) => (
              <li key={t.team}>
                <Link
                  href={`/teams/${t.teamSlug}`}
                  className="group flex items-center gap-3 border-b border-gray-800/70 py-2.5 text-sm transition-colors hover:text-[#E84A27]"
                >
                  <span
                    className="w-5 shrink-0 text-right text-xs font-semibold tabular-nums text-gray-500 group-hover:text-[#E84A27] font-(family-name:--font-oswald)"
                  >
                    {t.rank}
                  </span>
                  <Avatar
                    name={t.team}
                    src={teamLogoUrl(t.team)}
                    color={accentColor(t.team)}
                    size={28}
                    rounded="lg"
                  />
                  <span className="font-medium">{t.team}</span>
                </Link>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </main>
  );
}
