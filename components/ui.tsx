import Link from "next/link";

export function Nav({ crumbs }: { crumbs: { label: string; href?: string }[] }) {
  return (
    <nav className="flex flex-wrap items-center gap-1.5 text-xs mb-6">
      {crumbs.map((c, i) => {
        const isLast = i === crumbs.length - 1;
        return (
          <span key={i} className="flex items-center gap-1.5">
            {c.href && !isLast ? (
              <Link
                href={c.href}
                className="group inline-flex items-center gap-1.5 rounded-full border border-gray-700/70 bg-gray-900/70 px-3 py-1 font-medium text-gray-300 transition-colors hover:border-gray-500 hover:bg-gray-800 hover:text-white"
              >
                {i === 0 && (
                  <span
                    aria-hidden
                    className="text-gray-500 transition-transform group-hover:-translate-x-0.5 group-hover:text-white"
                  >
                    ←
                  </span>
                )}
                {c.label}
              </Link>
            ) : (
              <span className="font-medium text-gray-400">{c.label}</span>
            )}
            {!isLast && (
              <span aria-hidden className="text-gray-600">
                ›
              </span>
            )}
          </span>
        );
      })}
    </nav>
  );
}

export function Card({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`rounded-xl border border-gray-800 bg-gray-900/60 p-5 ${className}`}>
      {children}
    </div>
  );
}

// A 0–100 player-value chip, colored by tier. The single source of truth for how
// the value scale reads across the app (team rosters, player movement, …).
export function ValueBadge({ v }: { v: number }) {
  const color =
    v >= 80 ? "#4ade80" : v >= 65 ? "#a3e635" : v >= 50 ? "#facc15" : v >= 35 ? "#fb923c" : "#f87171";
  return (
    <span
      className="inline-flex items-center justify-center rounded px-1.5 py-0.5 text-[11px] font-bold tabular-nums"
      style={{ color, background: `${color}1a` }}
      title="Player value, 0–100"
    >
      {v}
    </span>
  );
}

export function SectionTitle({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <div className="flex items-baseline justify-between mb-4">
      <h2 className="text-sm font-semibold uppercase tracking-wider text-gray-300">{children}</h2>
      {hint && <span className="text-xs text-gray-600">{hint}</span>}
    </div>
  );
}

// A meta cell with a colored top rule — the building block of the hero grids.
export function MetaCell({
  label,
  value,
  sub,
  subColor,
  accent,
}: {
  label: string;
  value: React.ReactNode;
  sub?: string;
  subColor?: string;
  accent: string;
}) {
  return (
    <div className="pt-2" style={{ borderTop: `2px solid ${accent}` }}>
      <div className="text-[10px] uppercase tracking-[0.15em] text-gray-500">{label}</div>
      <div className="mt-1 text-xl sm:text-2xl font-semibold tabular-nums font-(family-name:--font-oswald)">
        {value}
        {sub && (
          <span className="ml-1 text-[11px] font-normal align-middle" style={{ color: subColor ?? "#6b7280" }}>
            {sub}
          </span>
        )}
      </div>
    </div>
  );
}

// An accent-topped metric tile for the stat strips.
export function StatTile({
  label,
  value,
  sub,
  accent,
}: {
  label: string;
  value: React.ReactNode;
  sub?: string;
  accent?: string;
}) {
  return (
    <div className="relative rounded-xl border border-gray-800 bg-gray-900/40 p-4 overflow-hidden">
      {accent && <div className="absolute inset-x-0 top-0 h-0.5" style={{ background: accent }} />}
      <div className="text-2xl font-bold tabular-nums font-(family-name:--font-oswald)">{value}</div>
      <div className="text-[11px] text-gray-500 uppercase tracking-wider mt-1">{label}</div>
      {sub && <div className="text-[11px] text-gray-600 mt-0.5">{sub}</div>}
    </div>
  );
}

// A small uppercase section label with an accent tick.
export function SectionLabel({
  children,
  hint,
  accent,
}: {
  children: React.ReactNode;
  hint?: string;
  accent: string;
}) {
  return (
    <div className="flex items-baseline justify-between mb-4">
      <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-gray-200">
        <span className="inline-block h-3 w-1 rounded-sm" style={{ background: accent }} />
        {children}
      </h2>
      {hint && <span className="text-[11px] text-gray-600">{hint}</span>}
    </div>
  );
}

// A percentile bar: green = strength, red = weakness. pct in [0,1].
export function PctBar({
  label,
  pct,
  value,
  goodHigh = true,
}: {
  label: string;
  pct: number;
  value: string;
  goodHigh?: boolean;
}) {
  const p = Math.max(0, Math.min(1, pct));
  const strength = goodHigh ? p : 1 - p;
  const hue = Math.round(strength * 130); // 0=red .. 130=green
  return (
    <div className="flex items-center gap-3 text-xs">
      <span className="w-28 text-gray-400 shrink-0">{label}</span>
      <div className="flex-1 h-2 rounded-full bg-gray-800 overflow-hidden">
        <div
          className="h-full rounded-full"
          style={{ width: `${p * 100}%`, backgroundColor: `hsl(${hue} 70% 50%)` }}
        />
      </div>
      <span className="w-12 text-right tabular-nums text-gray-300">{value}</span>
    </div>
  );
}

export function Pill({
  children,
  tone = "gray",
}: {
  children: React.ReactNode;
  tone?: "gray" | "green" | "red" | "blue" | "yellow" | "purple";
}) {
  const tones: Record<string, string> = {
    gray: "bg-gray-800 text-gray-300",
    green: "bg-green-500/15 text-green-400",
    red: "bg-red-500/15 text-red-400",
    blue: "bg-blue-500/15 text-blue-400",
    yellow: "bg-yellow-500/15 text-yellow-400",
    purple: "bg-purple-500/15 text-purple-400",
  };
  return (
    <span className={`text-xs px-2 py-0.5 rounded-full ${tones[tone]}`}>{children}</span>
  );
}

// Shot-profile bar: shows volume (width) and efficiency (color) per zone.
export function ShotZone({
  label,
  made,
  att,
  maxAtt,
  benchmark,
}: {
  label: string;
  made: number;
  att: number;
  maxAtt: number;
  benchmark: number; // league-ish reference fg% for this zone
}) {
  const pct = att ? made / att : 0;
  const rel = Math.max(0, Math.min(1, 0.5 + (pct - benchmark) * 2.5));
  const hue = Math.round(rel * 130);
  const width = maxAtt ? Math.max(4, (att / maxAtt) * 100) : 0;
  return (
    <div className="flex items-center gap-3 text-xs">
      <span className="w-20 text-gray-400 shrink-0">{label}</span>
      <div className="flex-1 h-5 rounded bg-gray-800/60 overflow-hidden relative">
        <div
          className="h-full rounded flex items-center px-2"
          style={{ width: `${width}%`, backgroundColor: `hsl(${hue} 65% 28%)` }}
        >
          <span className="text-[10px] font-medium tabular-nums" style={{ color: `hsl(${hue} 70% 70%)` }}>
            {att > 0 ? `${(pct * 100).toFixed(0)}%` : "—"}
          </span>
        </div>
      </div>
      <span className="w-14 text-right tabular-nums text-gray-600">
        {made}/{att}
      </span>
    </div>
  );
}
