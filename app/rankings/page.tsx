import Link from "next/link";
import { classBoard, returningBoard, type TeamClass, type ClassMember, type ClassKind } from "@/lib/rankings";
import { playerHref } from "@/lib/playerLinks";
import { Nav, Card, SectionLabel } from "@/components/ui";
import { Avatar } from "@/components/Avatar";
import { teamLogoUrl, accentColor } from "@/lib/assets";

function tierColor(v: number): string {
  return v >= 80 ? "#4ade80" : v >= 65 ? "#a3e635" : v >= 50 ? "#facc15" : v >= 35 ? "#fb923c" : "#f87171";
}

function MemberChip({ m }: { m: ClassMember }) {
  const c = tierColor(m.value);
  const href = playerHref(m.name);
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-gray-800 bg-gray-900/60 pl-2 pr-1 py-0.5 text-[11px]">
      {href ? (
        <Link href={href} className="text-gray-300 truncate max-w-[140px] hover:text-blue-400">
          {m.name}
        </Link>
      ) : (
        <span className="text-gray-300 truncate max-w-[140px]">{m.name}</span>
      )}
      <span className="text-gray-600 text-[10px]">{m.detail}</span>
      <span
        className="inline-flex items-center justify-center rounded-full px-1.5 font-bold tabular-nums"
        style={{ color: c, background: `${c}1a` }}
      >
        {m.value}
      </span>
    </span>
  );
}

function Board({ title, hint, board, empty = "no additions" }: { title: string; hint: string; board: TeamClass[]; empty?: string }) {
  const top = board[0]?.score || 1;
  return (
    <Card className="bg-gray-900/40 mb-6">
      <SectionLabel hint={hint} accent="#3b82f6">{title}</SectionLabel>
      <div className="space-y-1">
        {board.map((t) => {
          const accent = accentColor(t.team);
          return (
            <div key={t.team} className="flex items-start gap-3 py-2 border-b border-gray-800/70 last:border-0">
              <span className="w-6 shrink-0 text-right font-(family-name:--font-oswald) text-lg text-gray-500 tabular-nums">
                {t.rank}
              </span>
              <Link href={`/teams/${t.teamSlug}`} className="shrink-0">
                <Avatar name={t.team} src={teamLogoUrl(t.team)} color={accent} size={32} rounded="lg" />
              </Link>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <Link href={`/teams/${t.teamSlug}`} className="font-semibold text-sm hover:text-blue-400 truncate">
                    {t.team}
                  </Link>
                  <span className="shrink-0 font-(family-name:--font-oswald) text-lg tabular-nums" style={{ color: accent }}>
                    {t.score.toFixed(0)}
                  </span>
                </div>
                {/* score bar */}
                <div className="mt-1 h-1 rounded-full bg-gray-800 overflow-hidden">
                  <div className="h-full rounded-full" style={{ width: `${(t.score / top) * 100}%`, background: accent }} />
                </div>
                {/* members */}
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {t.members.length ? (
                    t.members.map((m) => <MemberChip key={`${m.kind}-${m.name}`} m={m} />)
                  ) : (
                    <span className="text-[11px] text-gray-700">{empty}</span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

const BOARDS: { kind: ClassKind; title: string; hint: string }[] = [
  { kind: "composite", title: "Composite Incoming Class", hint: "transfers + recruits" },
  { kind: "transfers", title: "Transfer Class", hint: "incoming portal adds" },
  { kind: "recruits", title: "Recruiting Class", hint: "2026 high-school commits" },
];

export default function RankingsPage() {
  const boards = BOARDS.map((b) => ({ ...b, data: classBoard(b.kind) }));

  return (
    <main className="min-h-screen bg-[#050505] text-white overflow-x-hidden">
      <div className="mx-auto max-w-5xl px-6 py-10">
        <Nav crumbs={[{ label: "Home", href: "/" }, { label: "Offseason Rankings" }]} />

        <div className="mb-2 text-[11px] uppercase tracking-[0.3em] text-blue-400">2026–27 Offseason</div>
        <h1 className="font-(family-name:--font-oswald) font-bold uppercase tracking-tight leading-[0.9] text-5xl mb-2">
          Offseason Rankings
        </h1>
        <p className="text-gray-400 mb-8 text-sm max-w-2xl">
          Each program&apos;s offseason haul, scored from its incoming players&apos; projected 0–100 values with
          diminishing returns (a star and depth both count; a sixth add barely moves it). Transfers are
          competition-adjusted; recruits use a placeholder rank curve.{" "}
          <Link href="/models#value" className="text-blue-400 hover:underline">How value works →</Link>
        </p>

        {boards.map((b) => (
          <Board key={b.kind} title={b.title} hint={b.hint} board={b.data} />
        ))}

        <p className="mb-3 text-sm text-gray-400 max-w-2xl">
          And who&apos;s coming back: each program&apos;s returning core — everyone on this year&apos;s
          roster who isn&apos;t graduating, transferring out, or NBA-bound — scored from their actual
          B1G value with the same diminishing returns. Players under 10% of minutes are excluded.
        </p>
        <Board
          title="Returning Class"
          hint="players coming back"
          board={returningBoard()}
          empty="none returning"
        />
      </div>
    </main>
  );
}
