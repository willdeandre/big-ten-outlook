import Link from "next/link";
import { projectLeague, recruitBpm } from "@/lib/models";
import { recruitValueFromRank } from "@/lib/value";
import { BIG10_TEAMS } from "@/lib/data";
import { Nav } from "@/components/ui";
import { CollapsibleCard } from "@/components/CollapsibleCard";
import fit from "@/data/recruiting/freshman-fit.json";
import aging from "@/data/fit/aging/aging-fit.json";
import identityFit from "@/data/fit/identity/identity-fit.json";
import translation from "@/data/fit/translation/translation-fit.json";

const ACCENT = "#E84A27"; // Illini orange, marks the fitted, validated work

// Inline "code" look used throughout the prose.
function C({ children }: { children: React.ReactNode }) {
  return <span className="font-mono text-gray-300">{children}</span>;
}

// Section divider that introduces a tier of content. The fitted tier gets the
// orange accent; the supporting / reference tiers stay muted so the eye lands
// on the models that are actually fit to data. The kicker line is optional.
function Tier({
  kicker,
  title,
  blurb,
  accent = false,
}: {
  kicker?: string;
  title: string;
  blurb: React.ReactNode;
  accent?: boolean;
}) {
  return (
    <div className="mb-5 mt-12 first:mt-0">
      <div className="flex items-center gap-3">
        <span
          className="inline-block h-4 w-1 rounded-sm"
          style={{ background: accent ? ACCENT : "#3f3f46" }}
        />
        {kicker && (
          <span
            className="text-[11px] font-semibold uppercase tracking-[0.2em]"
            style={{ color: accent ? ACCENT : "#71717a" }}
          >
            {kicker}
          </span>
        )}
      </div>
      <h2 className="mt-2 text-xl font-bold text-white">{title}</h2>
      <p className="mt-1 max-w-2xl text-sm text-gray-400 leading-relaxed">{blurb}</p>
    </div>
  );
}

// Small validation chip shown in a fitted card's header (the impressive stat).
function Fitted({ children }: { children: React.ReactNode }) {
  return (
    <span
      className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
      style={{ color: ACCENT, border: `1px solid ${ACCENT}55` }}
    >
      {children}
    </span>
  );
}

// The point of a model is what it taught you. Each fitted card ends with this
// isolated callout: the headline finding and the reason behind it, pulled out
// of the mechanics above so it can't be missed.
function Takeaway({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="mt-5 rounded-lg p-4"
      style={{ background: `${ACCENT}0d`, border: `1px solid ${ACCENT}40` }}
    >
      <div
        className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.2em]"
        style={{ color: ACCENT }}
      >
        Takeaway
      </div>
      <p className="text-sm text-gray-300 leading-relaxed">{children}</p>
    </div>
  );
}

export default function ModelsPage() {
  const league = projectLeague();
  const curve = [1, 3, 10, 20, 30, 50, 100, 150].map((rank) => ({
    rank,
    bpm: recruitBpm(rank),
    value: recruitValueFromRank(rank),
  }));

  const agingPct = Math.round((1 - aging.oos_rmse.aging / aging.oos_rmse.flat) * 100);
  const lambda = (identityFit.lambda as number).toFixed(2);
  const txOOS = translation.predictive.oos_rmse;
  const txAdj = translation.adjusted;

  // Shared style for the fitted-tier cards: an orange left rail so the four
  // data-fit models read as one emphasized group.
  const fittedCard = "mb-4 border-l-2 border-l-[#E84A27]";

  return (
    <main className="min-h-screen bg-gray-950 text-white p-8 max-w-5xl mx-auto">
      <Nav crumbs={[{ label: "Home", href: "/" }, { label: "Methodology" }]} />
      <h1 className="text-3xl font-bold mb-2">Models &amp; Methodology</h1>
      <p className="text-gray-400 mb-3 text-sm leading-relaxed">
        A scouting and roster-intelligence layer over public college basketball (BartTorvik) and recruiting (RSCI & 247) data for all{" "}
        {BIG10_TEAMS.length} Big Ten programs.
      </p>
      <p className="text-gray-400 mb-3 text-sm leading-relaxed">
        The heart of the project is <span className="text-white">four models fit to thousands of
        historical D1 player-seasons</span> and validated out of sample. Three of them answer the
        same question for the three kinds of players who make up a roster:{" "}
        <span className="text-white">how good will this player be in the coming season?</span> One
        model for <span className="text-white">recruits</span>, one for{" "}
        <span className="text-white">returners</span>, and one for{" "}
        <span className="text-white">transfers</span>. The fourth projects how a reshaped roster
        changes a team&apos;s offensive style.
      </p>
      <p className="text-gray-400 mb-8 text-sm leading-relaxed">
        Everything after those four is the machinery that puts their outputs on one comparable scale
        and turns them into team ratings, depth charts, and scouting reports. The fitted work comes
        first; the supporting machinery and the reference details follow.
      </p>

      {/* ════════════════════ TIER 1 · THE FITTED MODELS ════════════════════ */}
      <Tier
        accent
        title="The Fitted Models"
        blurb="The first three each project one group of players a year forward (recruits, returners, transfers); the fourth projects a team's offensive identity. Every one learns its parameters from historical outcomes and is checked against held-out seasons before it ships."
      />

      {/* Recruit Prior */}
      <CollapsibleCard
        id="fresh"
        className={fittedCard}
        title={
          <span className="flex items-center gap-2">
            1 · Recruit Prior <Fitted>R² {fit.r2_conditional_mean}</Fitted>
          </span>
        }
        hint="recruiting rank → freshman BPM"
      >
        <p className="text-sm text-gray-400 mb-3">
          No box scores exist for the 2026 class yet, so a recruit&apos;s value is a{" "}
          <span className="text-white">prior</span> keyed on national recruiting rank, and it is{" "}
          <span className="text-white">fitted on real data</span>: every{" "}
          <span className="text-white">RSCI top-100 recruit from 2017–2025</span> (~900 players)
          paired with how they <em>actually</em> performed as a freshman, regressed log-linear.
        </p>
        <p className="text-sm text-gray-400 mb-3">
          Each historical recruit is
          matched to their actual freshman season in BartTorvik&apos;s player export (every D1
          player-season, 2018–2026), landing{" "}
          <span className="text-white">{fit.n} matched freshman seasons</span> (~93% of rankable
          recruits). Recruits who never logged a D1 freshman season (they went pro or overseas) are
          excluded rather than floored, so the model predicts the expected output of a recruit{" "}
          <span className="text-white">who enrolls and plays</span>.
        </p>
        <pre className="bg-gray-950 border border-gray-800 rounded-lg p-4 text-sm text-green-300 overflow-x-auto mb-3">
{`BPM(rank) = a + b · ln(rank)
          = ${fit.a} + (${fit.b}) · ln(rank)          (n = ${fit.n})

#1 → ${recruitBpm(1).toFixed(1)}   #10 → ${recruitBpm(10).toFixed(1)}   #50 → ${recruitBpm(50).toFixed(
  1
)}   #100 → ${recruitBpm(100).toFixed(1)}   #250 → ${recruitBpm(250).toFixed(1)}`}
        </pre>
        <p className="text-sm text-gray-400 mb-2">
          Log-linear is chosen over the 3-parameter exponential we also fit (both explain the top-100
          about equally) for one reason: it keeps <span className="text-white">declining past rank
          100</span>, where we have no training data, instead of flattening to a positive floor, so a
          #250 isn&apos;t credited like a #100. An unranked commit is scored at an effective rank of{" "}
          <C>{fit.unranked_rank}</C>.
        </p>
        <p className="text-sm text-gray-400 mb-2">
          <span className="text-gray-200">How good is the fit?</span> A prior only claims to predict
          the <span className="text-white">expected </span> outcome for a given rank, not any one
          player&apos;s season (the same rank produces both stars and busts). Measured that way,
          against the <span className="text-white">average freshman BPM at each rank</span>, the
          curve hits <C>R² = {fit.r2_conditional_mean}</C>: recruiting rank explains ~
          {Math.round((fit.r2_conditional_mean as number) * 100)}% of the variance in how a rank tier
          performs. It tracks the binned means closely:
        </p>
        <pre className="bg-gray-950 border border-gray-800 rounded-lg p-4 text-sm text-green-300 overflow-x-auto mb-3">
{`rank      n   mean BPM   fitted
 1–3     24      6.92      7.06
 4–10    60      4.96      4.94
11–20    87      4.42      3.59
21–35   129      2.28      2.59
36–50   125      1.83      1.86
51–70   171      0.97      1.28
71–100  244      0.86      0.69`}
        </pre>
        <p className="text-sm text-gray-400 mb-3">
          The fitted BPM is then routed through the <em>same</em>{" "}
          <a href="#value" className="text-blue-400 hover:underline">player-value mapping</a> every
          other prospect uses (role treated as league-neutral). Fitted value by rank:
        </p>
        <div className="flex flex-wrap gap-3">
          {curve.map((c) => (
            <div key={c.rank} className="text-center bg-gray-950 border border-gray-800 rounded px-3 py-2">
              <div className="text-xs text-gray-500">#{c.rank}</div>
              <div className="text-sm tabular-nums font-medium">{c.value}</div>
              <div className="text-[10px] tabular-nums text-gray-600">{c.bpm.toFixed(1)} BPM</div>
            </div>
          ))}
        </div>
        <Takeaway>
          Recruiting rank predicts the <span className="text-white">average</span>, not the player.
          It explains ~{Math.round((fit.r2_conditional_mean as number) * 100)}% of the variance in
          mean freshman BPM per rank tier, but almost nothing about a single prospect, because the
          same rank yields both stars and busts. That&apos;s exactly why a recruit enters as a{" "}
          <span className="text-white">prior</span> (an expected value to be updated once real games
          arrive), never as a confident forecast. The log-linear shape matters too: it keeps falling
          past rank 100, so a #250 is never quietly credited like a #100.
        </Takeaway>
        <p className="text-[11px] text-gray-600 mt-3">
          Pipeline: <C>gather-outcomes.py</C> → <C>join-outcomes.py</C> →{" "}
          <C>fit-freshman.py</C> (<C>freshman-fit.json</C>). Caveat: fit on RSCI rank, applied to the
          247 composite; trained on the top 100, so deeper ranks are extrapolation.
        </p>
      </CollapsibleCard>

      {/* Returner Aging Curve */}
      <CollapsibleCard
        id="aging"
        className={fittedCard}
        title={
          <span className="flex items-center gap-2">
            2 · Returner Aging Curve <Fitted>{agingPct}% better RMSE</Fitted>
          </span>
        }
        hint="how a returner's BPM ages a year"
      >
        <p className="text-sm text-gray-400 mb-3">
          A returning player isn&apos;t the same player next year; he develops, and an unusually high
          or low season partly regresses. Rather than carry last year&apos;s BPM forward flat, we
          project it with a curve{" "}
          <span className="text-white">fitted on {aging.n.toLocaleString()} same-school consecutive
          D1 seasons</span> (a player at one school in back-to-back years, with no competition change
          to confound it):
        </p>
        <pre className="bg-gray-950 border border-gray-800 rounded-lg p-4 text-sm text-green-300 overflow-x-auto mb-3">
{`BPM_next = α(class) + β · BPM_this

α  (development bump)   Fr→So ${aging.alpha.Fr >= 0 ? "+" : ""}${aging.alpha.Fr.toFixed(2)}   So→Jr ${aging.alpha.So >= 0 ? "+" : ""}${aging.alpha.So.toFixed(2)}   Jr→Sr ${aging.alpha.Jr >= 0 ? "+" : ""}${aging.alpha.Jr.toFixed(2)}
β  (mean-reversion)     ${aging.beta}        // next-year BPM pulls ~${Math.round((1 - aging.beta) * 100)}% toward the mean`}
        </pre>
        <p className="text-sm text-gray-400 mb-2">
          Two intuitive effects. <span className="text-white">Development</span> is largest for the
          youngest players (the Fr→So jump) and tapers with age.{" "}
          <span className="text-white">Mean-reversion</span> (<C>β &lt; 1</C>) pulls extreme seasons
          back: a <C>+12</C> freshman projects to ~<C>{(aging.alpha.Fr + aging.beta * 12).toFixed(1)}</C>,
          a <C>−4</C> bounces up to ~<C>{(aging.alpha.Fr + aging.beta * -4).toFixed(1)}</C>. A 5th-year
          or unknown class falls back to the smallest (Jr→Sr) bump.
        </p>
        <p className="text-sm text-gray-400 mb-2">
          Out of sample, predicting a
          player&apos;s actual next-season BPM, the curve beats a flat carry-forward by{" "}
          <span className="text-white">{agingPct}%</span> (RMSE <C>{aging.oos_rmse.aging}</C> vs{" "}
          <C>{aging.oos_rmse.flat}</C>). So every returner&apos;s BPM is run through this curve before
          it feeds the projected rotation and the standings. This is the returner half of the same
          development-and-regression story the{" "}
          <a href="#translate" className="text-blue-400 hover:underline">competition translation</a>{" "}
          (§3) measures for transfers; the two are fit in one framework so they stay consistent.
        </p>
        <Takeaway>
          Last year&apos;s BPM is the wrong number to carry forward. Players don&apos;t stay put: the
          young ones improve the most, and outlier seasons (good or bad) regress toward the mean.
          Modeling both of those movements instead of freezing the stat cuts next-season prediction
          error by <span className="text-white">{agingPct}%</span> out of sample. In practice that
          means a breakout freshman is projected up, while a player who posted a fluky career year
          is sensibly pulled back rather than penciled in to repeat it.
        </Takeaway>
        <p className="text-[11px] text-gray-600">
          Pipeline: <C>fit-aging.py</C> → <C>aging-fit.json</C> → <C>lib/models.ts</C> <C>agedBpm()</C>.
          BPM winsorized to <C>[{aging.bpm_clip[0]}, {aging.bpm_clip[1]}]</C> for the fit. Caveat:
          transfers aren&apos;t aged on top of their competition translation yet.
        </p>
      </CollapsibleCard>

      {/* Competition Translation */}
      <CollapsibleCard
        id="translate"
        className={fittedCard}
        title={
          <span className="flex items-center gap-2">
            3 · Competition Translation <Fitted>3,767 transfers</Fitted>
          </span>
        }
        hint="discounting box production to Big Ten level"
      >
        <p className="text-sm text-gray-400 mb-3">
          A transfer&apos;s production was earned against a different schedule. Before it counts,
          it&apos;s discounted toward Big Ten level: OBPM was earned vs the <em>defenses</em> the old
          team faced, DBPM vs the <em>offenses </em> faced, so each is adjusted by the matching
          opponent-efficiency gap (BartTorvik T-Rank &quot;Opponent Offensive Efficiency / Opponent Defensive Efficiency&quot;):
        </p>
        <pre className="bg-gray-950 border border-gray-800 rounded-lg p-4 text-sm text-green-300 overflow-x-auto mb-3">
{`projOBPM = OBPM − k · (oppDE_old − b1gOppDE)     // weaker defenses faced → discount
projDBPM = DBPM − k · (b1gOppOE − oppOE_old)     // weaker offenses faced → discount
projBPM  = projOBPM + projDBPM
k = 0.10   (translation coefficient, fit on real transfers)

A B1G or unknown old team applies no adjustment (gap ≈ 0).`}
        </pre>
        <p className="text-sm text-gray-400 mb-2">
          <span className="text-gray-200">The coefficient is empirical.</span> <C>k = 0.10</C> is
          calibrated from a regression on <span className="text-white">{txAdj ? translation.n_transfers.toLocaleString() : "3,767"} real
          D1→D1 transfers</span> (2018–2026): for each, regress the change in box production on the
          change in opponent quality, controlling for development, role, and mean-reversion.
        </p>
        <p className="text-sm text-gray-400 mb-2">
          With those controls, the coefficient on the competition gap comes out to just{" "}
          <C>{txAdj.k_pooled} ± {txAdj.se}</C>: small, and even slightly negative. It holds steady no
          matter how we slice the data. Splitting it by side of the ball gives nearly the same number
          on offense (<C>{txAdj.k_offense}</C>) and defense (<C>{txAdj.k_defense}</C>). Splitting it
          by direction of the move gives nearly the same number for players stepping up to tougher
          leagues (<C>{txAdj.k_up}</C>) and players stepping down (<C>{txAdj.k_down}</C>). The same
          regression also measures the average year-over-year improvement, a{" "}
          <C>+{txAdj.development_bpm_per_yr}</C> BPM development bump.
        </p>
        <p className="text-sm text-gray-400 mb-2">
          <span className="text-gray-200">The surprising part: </span> the raw fitted coefficient
          comes out near zero. You&apos;d expect production to fall when a player steps up in
          competition, so a coefficient of ~0 looks wrong at first. The reason it isn&apos;t is{" "}
          <span className="text-white">selection</span>: players don&apos;t transfer at random. The
          ones who move up to tougher leagues tend to be the <em>ascending</em> players, and they
          hold (or even raise) their production despite the harder schedule, which masks the
          competition penalty in the raw numbers. A literal zero would let a weak-league transfer
          carry their full inflated line into the Big Ten, which is backwards for a roster-building
          tool, so we keep the adjustment pointed the right direction at a deliberately humble{" "}
          <C>0.10</C>.
        </p>
        <p className="text-sm text-gray-400 mb-2">
          The proof is out of sample. Predicting a transfer&apos;s actual next-season BPM on
          held-out data, a bigger hand-set penalty is monotonically <em>worse</em>, and the small
          data-fit value beats even applying no adjustment at all:
        </p>
        <pre className="bg-gray-950 border border-gray-800 rounded-lg p-4 text-sm text-green-300 overflow-x-auto mb-3">
{`out-of-sample RMSE, predicting a transfer's next-season BPM
  k = 0.53   (old hand guess)      ${txOOS["k=0.53 (old)"].toFixed(2)}
  k = 0.40   (later hand guess)    ${txOOS["k=0.40 (current)"].toFixed(2)}
  k = 0      (no adjustment)       ${txOOS["no translation (k=0)"].toFixed(2)}
  fitted     (small, from data)    ${txOOS["fitted k=-0.11 (no dev)"].toFixed(2)}   ← best`}
        </pre>
        <p className="text-sm text-gray-400 mb-2">
          The same regression also surfaced an average <span className="text-white">+0.64 BPM/year
          development bump</span> and clear mean-reversion for returning players. Those are exactly
          the two effects the{" "}
          <a href="#aging" className="text-blue-400 hover:underline">returner aging curve</a> (§2)
          applies, so the two models share one regression framework and agree with each other rather
          than pulling in different directions.
        </p>
        <Takeaway>
          Stepping up in competition costs a transfer far less production than intuition says.
          Trained on 3,767 real moves, the data shows almost no raw penalty, because the players who
          move up are the ascending ones (selection, not a free lunch). The practical lesson is a
          warning against the obvious guess: a large competition discount, the kind a human would
          hand-set, predicts a transfer&apos;s Big Ten production <span className="text-white">worse
          than applying no adjustment at all</span>. So we keep only a small, directionally-correct{" "}
          <C>k = 0.10</C>, enough to avoid importing an inflated weak-league line without
          over-punishing the move.
        </Takeaway>
        <p className="text-[11px] text-gray-600">
          Pipeline: <C>gather-teamresults.py</C> → <C>fit-translation.py</C> →{" "}
          <C>translation-fit.json</C>. The honest open problem is{" "}
          <span className="text-gray-400">selection</span> itself: who transfers up vs down
          isn&apos;t random, so the clean causal penalty is only partly identified. Live team quality
          comes from BartTorvik T-Rank (<C>trank_2026.csv</C>).
        </p>
      </CollapsibleCard>

      {/* Offensive Identity shrinkage */}
      <CollapsibleCard
        id="identity"
        className={fittedCard}
        title={
          <span className="flex items-center gap-2">
            4 · Offensive Identity (λ) <Fitted>λ = {lambda}, fitted</Fitted>
          </span>
        }
        hint="four-factor projection, shrinkage fit to data"
      >
        <p className="text-sm text-gray-400 mb-3">
          Each team page projects the offensive four factors (eFG%, TO%, OR%, tempo) from the
          personnel actually on the floor next year. The work is done in{" "}
          <span className="text-white">standard-deviation space against a league prior</span>, so
          projections stay within realistic Big Ten ranges. The key knob, how much a roster change
          actually moves the projection, is itself <span className="text-white">fitted</span>.
        </p>
        <pre className="bg-gray-950 border border-gray-800 rounded-lg p-4 text-sm text-green-300 overflow-x-auto mb-3">
{`Prior:    the 18 B1G teams' 2025-26 actuals → mean μ, SD σ  (per factor)
Standing: z_now = (actual − μ) / σ
Move:     Δz = λ · (projSignal − lastSignal) / σ_signal
            λ = ${lambda}   (fitted shrinkage)
z_proj    = clamp( z_now + Δz , −2.5 … +2.5 )
projected = μ + z_proj · σ`}
        </pre>
        <p className="text-sm text-gray-400 mb-2">
          A team starts at its current league standing, then slides by how much its weighted roster
          signal changes, measured in units of the league&apos;s spread, so &quot;worst possible&quot;
          lands near the actual worst B1G team (≈ −2.5σ), never a fictional 10% OR rate. An unchanged
          roster has <C>Δz = 0</C> and stays put.
        </p>
        <p className="text-sm text-gray-400 mb-2">
          <span className="text-gray-200">The shrinkage <C>λ = {lambda}</C> is fitted.</span>{" "}
          Team-level factors are stickier than the raw player-signal swing implies, so the change is
          down-weighted before it&apos;s applied. <C>fit-identity.py</C> regresses the actual
          year-over-year change in team <span className="text-white">eFG%</span> (the one four-factor
          reconstructable as a true team value from player box files) on its standardized
          roster-signal change over{" "}
          <span className="text-white">{(identityFit.n as number).toLocaleString()} consecutive D1
          team-seasons</span>. The fit lands at <C>λ = {lambda}</C> and validates out of sample: RMSE{" "}
          <C>{identityFit.oos_rmse.fitted_const}</C>, better than either trusting the raw signal more
          (<C>0.6 → {identityFit.oos_rmse.current_0p6}</C>) or freezing the factor entirely
          (<C>0 → {identityFit.oos_rmse.freeze_0}</C>).
        </p>
        <p className="text-sm text-gray-400 mb-2">
          <span className="text-gray-200">Does it depend on continuity?</span> The fit says it does,
          but <span className="text-white">inversely and only weakly</span>:{" "}
          <C>λ(c) = {identityFit.lambda_continuity.b0} − {Math.abs(identityFit.lambda_continuity.b1 as number)}·c</C>.
          A near-intact roster gets <em>less</em> trust (its tiny swing is mostly noise), a rebuilt
          roster more. The out-of-sample gain over a single constant is marginal
          (<C>{identityFit.oos_rmse.fitted_continuity}</C> vs <C>{identityFit.oos_rmse.fitted_const}</C>),
          so a constant <C>λ</C> is used, applied to all three personnel factors.{" "}
          <span className="text-white">Tempo</span> has no clean per-player analog and carries forward unchanged.
        </p>
        <p className="text-sm text-gray-400 mb-2">
          <span className="text-gray-200">One domain caveat.</span> The <C>λ = {lambda} </C> is fit
          over many seasons, most of them predating the modern transfer portal. Back then a roster
          mostly returned, so a change in its signal was a fairly clean read on a known group. Today
          a swing is driven by a churn of new arrivals whose fit, role, and chemistry are far less
          certain, which makes that swing a noisier predictor of a team&apos;s actual eFG%. Pooled
          over a mostly low-turnover history, <C>{lambda}</C> is therefore probably{" "}
          <span className="text-white">a touch high</span> for the portal era; a fit weighted toward
          recent seasons would likely settle a bit lower.
        </p>
        <Takeaway>
          A team&apos;s offensive identity is sticky, so personnel turnover shifts it far less than
          the raw roster swing implies. The fit says trust only about{" "}
          <span className="text-white">{Math.round((identityFit.lambda as number) * 100)}% </span> of
          the apparent change, and that restraint validates: it beats both trusting the signal more
          and freezing the factor entirely. The result is a projection that moves in the right
          direction when a roster genuinely reshapes, but stays anchored to who the team has been
          rather than lurching to whatever this offseason&apos;s arrivals would suggest in isolation.
        </Takeaway>
        <p className="text-[11px] text-gray-600">
          Transfers bring their full old-school line, minutes floored at a 20% role. Team OR%
          isn&apos;t a perfectly linear function of weighted individual OR%, so a single team&apos;s
          magnitude is approximate, but ranking and realism beat an unbounded ratio. Pipeline:{" "}
          <C>fit-identity.py</C> → <C>identity-fit.json</C>.
        </p>
      </CollapsibleCard>

      {/* ════════════════════ TIER 2 · SUPPORTING MODELS ════════════════════ */}
      <Tier
        title="Supporting Models"
        blurb="The heuristics and bookkeeping that turn the fitted outputs into a single comparable scale, team ratings, rotations, and scouting reads. Calibrated where possible, but not themselves fit to historical outcomes."
      />

      {/* Player Value 0–100 */}
      <CollapsibleCard
        id="value"
        className="mb-4"
        defaultOpen={false}
        title="5 · Player Value (0–100)"
        hint="one scale for every prospect"
      >
        <p className="text-sm text-gray-400 mb-3">
          The common currency: a single comparable rating for returners, incoming and outgoing
          transfers, and recruits, so a portal add, a draft loss, and a freshman all read on the same
          scale. <C>50</C> ≈ a median B1G rotation player, <C>~99</C> a star, <C>~1</C> a deep-bench
          arrow. Each type reaches the number by its own on-ramp but lands on one distribution.
        </p>
        <p className="text-sm text-gray-400 mb-2">
          For players, the{" "}
          <a href="#translate" className="text-blue-400 hover:underline">competition-translated</a>{" "}
          <C>projBPM</C> is combined with Min%, which is both a <em>quality signal</em> (a coach who
          plays you 75% of minutes is telling you something) and a <em>confidence signal</em> (a
          25%-minutes line is noisier). Standardize against the B1G rotation, blend quality and role,
          squash through a normal CDF:
        </p>
        <pre className="bg-gray-950 border border-gray-800 rounded-lg p-4 text-sm text-green-300 overflow-x-auto mb-3">
{`z = 0.7 · z(projBPM) + 0.3 · z(Min%)         // vs the B1G rotation distribution
value = round( 1 + 99 · Φ(z) )                // Φ = normal CDF → 1–100`}
        </pre>
        <p className="text-sm text-gray-400">
          <span className="text-gray-200">Recruits</span> have no box score, so the{" "}
          <a href="#fresh" className="text-blue-400 hover:underline">recruit prior</a> turns rank
          into a fitted freshman BPM, which enters this very mapping with role treated as
          league-neutral. Same distribution, different on-ramp.
        </p>
      </CollapsibleCard>

      {/* Projected Team Rating */}
      <CollapsibleCard
        id="proj"
        className="mb-4"
        defaultOpen={false}
        title="6 · Projected Team Rating (O &amp; D)"
        hint="ranks the 2026-27 league"
      >
        <p className="text-sm text-gray-400 mb-3">
          Offense and defense are projected <span className="text-white">separately</span>. Each
          starts from last year&apos;s actual rating (which already captures scheme, synergy, and
          schedule that box scores miss), then moves by the{" "}
          <span className="text-white">change in the rotation&apos;s box contribution</span>: the
          minutes-weighted mean OBPM (offense) / DBPM (defense) over next year&apos;s rotation vs last
          year&apos;s.
        </p>
        <pre className="bg-gray-950 border border-gray-800 rounded-lg p-4 text-sm text-green-300 overflow-x-auto mb-3">
{`projAdjO = adjO + kO · (avgProjOBPM − avgLastOBPM) − leagueMeanMoveO
projAdjD = adjD − kD · (avgProjDBPM − avgLastDBPM) − leagueMeanMoveD

kO, kD         = pts/100 per unit of roster avg-BPM, calibrated on the league (≈1.3)
leagueMeanMove = average move across all 18 teams, subtracted to re-center`}
        </pre>
        <p className="text-sm text-gray-400 mb-2">
          Roster avg-BPM explains only ~28% of a team&apos;s rating; the rest is schedule, scheme,
          and synergy, so the actual number is the best baseline and we only let the{" "}
          <span className="text-white">change</span> in personnel move it. Departures are priced at
          face value but arrivals at a regressed prior, so the raw projection drifts nearly the whole
          league down at once (it dropped 16 of 18 teams). Subtracting the{" "}
          <span className="text-white">league-mean move</span> cancels that shared drift, leaving the
          projection <span className="text-white">zero-sum across the B1G</span>, with every rank and
          the spacing between teams unchanged.
        </p>
        <p className="text-sm text-gray-400 mb-2">
          The roster-ranking number is a minutes-weighted total of each player&apos;s{" "}
          <span className="text-white">projected 2026–27 BPM</span> over the full rotation: returners{" "}
          <a href="#aging" className="text-blue-400 hover:underline">aged forward</a>, transfers{" "}
          <a href="#translate" className="text-blue-400 hover:underline">competition-translated</a>,
          recruits via the <a href="#fresh" className="text-blue-400 hover:underline">freshman prior</a>.
        </p>
        <pre className="bg-gray-950 border border-gray-800 rounded-lg p-4 text-sm text-green-300 overflow-x-auto mb-3">
{`teamScore = Σ  minuteShare_i × BPM_i   over the projected rotation`}
        </pre>
        <p className="text-sm text-gray-400 mb-2">Current projected B1G order (by teamScore):</p>
        <ol className="text-sm text-gray-400 grid grid-cols-2 gap-x-6 gap-y-0.5">
          {league.map((t) => (
            <li key={t.team} className="flex justify-between">
              <Link href={`/teams/${t.teamSlug}`} className="hover:text-blue-400">
                {t.rank}. {t.team}
              </Link>
              <span className="tabular-nums text-gray-600">{t.projScore.toFixed(2)}</span>
            </li>
          ))}
        </ol>
      </CollapsibleCard>

      {/* Rotation & minute shares */}
      <CollapsibleCard
        id="roster-build"
        className="mb-4"
        defaultOpen={false}
        title="7 · Projected rotation &amp; minute shares"
        hint="how minutes are allocated"
      >
        <p className="text-sm text-gray-400 mb-3">
          Total available minutes share is 1.0. Returners anchor on last year&apos;s minutes; new
          pieces fill the gap left by departures, scaled by expected role:
        </p>
        <pre className="bg-gray-950 border border-gray-800 rounded-lg p-4 text-sm text-green-300 overflow-x-auto mb-3">
{`returnerWeight = Σ  last-year Min%
incomingWeight = Σ  max(transfer Min%, 20)     // floor a transfer at a 20% role
recruitWeight  = Σ  25  per recruit            // assume a meaningful freshman role
minuteShare_i  = weight_i / (returnerWeight + incomingWeight + recruitWeight)`}
        </pre>
        <p className="text-sm text-gray-400">
          The BPM each player carries is their <span className="text-gray-200">projected next
          season</span>, not last year&apos;s raw line: returners{" "}
          <a href="#aging" className="text-blue-400 hover:underline">aged forward</a>, transfers{" "}
          <a href="#translate" className="text-blue-400 hover:underline">translated</a>, recruits via
          the <a href="#fresh" className="text-blue-400 hover:underline">freshman prior</a>, so every
          group is on the same footing before minutes weight them. This weighting is what drives the{" "}
          <a href="#proj" className="text-blue-400 hover:underline">projected standings</a> (the{" "}
          <C>teamScore</C> sum above) and the starter-to-bench order of the depth chart on each team
          page.
        </p>
      </CollapsibleCard>

      {/* Position assignment */}
      <CollapsibleCard
        id="depth"
        className="mb-4"
        defaultOpen={false}
        title="8 · Position assignment"
        hint="5-spot depth chart"
      >
        <p className="text-sm text-gray-400 mb-3">
          The projected depth chart is a real five-spot chart. Recruits use their recruiting-service
          position; everyone else (we have heights, not listed positions) is bucketed by height:
        </p>
        <pre className="bg-gray-950 border border-gray-800 rounded-lg p-4 text-sm text-green-300 overflow-x-auto mb-3">
{`PG  ≤ 6'3"   ·   SG  6'4"–6'6"   ·   SF  6'7"–6'8"   ·   PF  6'9"–6'10"   ·   C  ≥ 6'11"`}
        </pre>
        <p className="text-sm text-gray-400">
          Recruit labels map directly (<C>CG → SG</C>); within each position, players sort by
          projected minute share then BPM, up to five deep. Caveat: bucketing by height alone puts a
          6&apos;4&quot; lead guard in SG, so height is a proxy for position, not a substitute.
        </p>
      </CollapsibleCard>

      {/* Scouting cards */}
      <CollapsibleCard
        id="scout"
        className="mb-4"
        defaultOpen={false}
        title="9 · Scouting cards (defensive game plan)"
        hint="one rule per suggestion"
      >
        <p className="text-sm text-gray-400 mb-3">
          Each <Link href="/teams" className="text-blue-400 hover:underline">team page</Link> ends
          with a scouting card for everyone you&apos;ll face: returning rotation players
          (<C>minPct ≥ 20</C>), incoming transfers, and incoming freshmen. For the players with a
          college box score (returners and transfers), it&apos;s an{" "}
          <span className="text-white">extensible rule set</span>: each suggestion is one function
          that reads a box-score profile and returns a note or nothing, so an average player simply
          shows no notes, and every note references the stat behind it. The rules and thresholds:
        </p>
        <ul className="text-sm text-gray-400 list-disc pl-5 space-y-1.5 mb-3">
          <li>
            <span className="text-gray-200">Closeout.</span> <C>SAG OFF</C> if <C>3PA &lt; 25</C>;
            once <C>3PA ≥ 50</C>: <C>CLOSE OUT</C> at <C>≥ 37%</C>, <C>LEAVE OPEN</C> below{" "}
            <C>30%</C>, <C>HELP OFF</C> in the <C>30–33%</C> band.
          </li>
          <li>
            <span className="text-gray-200">Screen coverage.</span> <C>GO OVER</C> a <C>≥ 37%</C>{" "}
            shooter, <C>GO UNDER</C> a <C>&lt; 30%</C> one (both need <C>3PA ≥ 50</C>).
          </li>
          <li>
            <span className="text-gray-200">Interior finishing.</span> <C>INTERIOR THREAT</C> for a
            big at <C>≥ 70%</C> on <C>≥ 150</C> close 2s; <C>CONTAIN DRIVE</C> for a guard at{" "}
            <C>≥ 60%</C> on <C>≥ 40</C> interior attempts.
          </li>
          <li>
            <span className="text-gray-200">Rebounding.</span> <C>BOX OUT</C> at <C>OR% ≥ 8</C>;{" "}
            <C>LEAK OUT</C> at <C>OR% &lt; 2</C>.
          </li>
          <li>
            <span className="text-gray-200">Ball pressure.</span> <C>PICK UP EARLY</C> at{" "}
            <C>Ast% ≥ 22</C>, <C>PRESSURE BALL</C> at <C>TO% ≥ 20</C>, both gated on <C>Usg ≥ 16</C>.
          </li>
        </ul>
        <p className="text-sm text-gray-400 mb-3">
          <span className="text-gray-200">Freshmen</span> have no college box score, so they get a
          parallel treatment. We scrape each recruit&apos;s written 247Sports evaluation (the
          national hoops bios largely authored by Adam Finkelstein), run a natural-language read over
          the high-major prospects to pull out what they project to do well and poorly, and map those
          signals onto the <span className="text-white">same scouting-tip vocabulary</span> the
          box-score cards use. A freshman then slots into the team scouting report alongside returners
          and transfers. It stays deliberately conservative: a bio that&apos;s all projection with no
          concrete tendency gets no tips rather than invented ones.
        </p>
        <p className="text-sm text-gray-400 mb-3">
          <span className="text-gray-200">Your own notes.</span> Every scouting card also has a{" "}
          <span className="text-white">My notes</span> field, so you can add your own observations on
          any player right alongside the model&apos;s read. Notes save to your browser and persist
          across visits, keeping the staff&apos;s film notes and the automated tips in one place.
        </p>
        <p className="text-[11px] text-gray-600">
          Deliberately broad: every box-score read is a plain rate. Implemented in{" "}
          <C>lib/models.ts</C> (<C>defenderCard</C> / <C>teamScoutCards</C>) and{" "}
          <C>lib/recruit-scout.ts</C> (<C>recruit-bios.json</C> → <C>recruit-scout.json</C>).
        </p>
      </CollapsibleCard>

      {/* Offseason rankings */}
      <CollapsibleCard
        id="swing"
        className="mb-4"
        defaultOpen={false}
        title="10 · Offseason rankings"
        hint="offseason haul, scored"
      >
        <p className="text-sm text-gray-400 mb-3">
          The <Link href="/rankings" className="text-blue-400 hover:underline">offseason rankings</Link>{" "}
          grade each program&apos;s haul off the{" "}
          <a href="#value" className="text-blue-400 hover:underline">0–100 player values</a>. Three
          incoming boards (composite, transfers only, recruits only) plus a Returning Class board
          score with <span className="text-white">diminishing returns</span>, so a star and real
          depth both count while a sixth addition barely moves the needle:
        </p>
        <pre className="bg-gray-950 border border-gray-800 rounded-lg p-4 text-sm text-green-300 overflow-x-auto mb-3">
{`classScore = Σ  value_i · decay^(i−1)        (values sorted high → low)
decay = 0.9`}
        </pre>
        <p className="text-sm text-gray-400">
          Incoming transfers use the competition-translated value, recruits the recruit prior; the
          returning side values each player from their <em>actual</em> B1G box line (no translation).
          Players under <C>OUT_MIN_PCT = 10</C> are dropped, because below ~10% minutes a BPM is
          small-sample noise, the same floor the value distribution is calibrated on.
        </p>
      </CollapsibleCard>

      {/* ════════════════════ TIER 3 · REFERENCE & DATA ════════════════════ */}
      <Tier
        title="Reference &amp; Data"
        blurb="Definitions, roster bookkeeping, the parsing pipeline, image assets, and full sourcing."
      />

      {/* Glossary */}
      <CollapsibleCard id="glossary" className="mb-4" defaultOpen={false} hint="metrics used everywhere" title="Conventions &amp; glossary">
        <p className="text-sm text-gray-400 mb-3">
          Advanced stats come off BartTorvik player pages; four factors and ratings off the game
          logs. Percentile bars rank a value against the B1G rotation pool (players with ≥ 15%
          minutes), green = strength, red = weakness.
        </p>
        <ul className="text-sm text-gray-400 grid sm:grid-cols-2 gap-x-6 gap-y-1.5">
          <li><span className="text-gray-200">BPM</span>: box plus-minus; net points per 100 vs an average player.</li>
          <li><span className="text-gray-200">OBPM / DBPM</span>: the offensive and defensive halves of BPM.</li>
          <li><span className="text-gray-200">PRPG!</span>: BartTorvik&apos;s &quot;points responsible per game.&quot;</li>
          <li><span className="text-gray-200">Usg</span>: usage rate; share of team possessions a player finishes.</li>
          <li><span className="text-gray-200">TS%</span>: true shooting; points per shooting possession.</li>
          <li><span className="text-gray-200">eFG%</span>: effective FG% (credits the extra point on a three).</li>
          <li><span className="text-gray-200">OR% / DR%</span>: share of available offensive / defensive rebounds grabbed.</li>
          <li><span className="text-gray-200">Ast% / TO%</span>: assist and turnover rates.</li>
          <li><span className="text-gray-200">Stl% / Blk%</span>: steal and block rates.</li>
          <li><span className="text-gray-200">FTR</span>: free-throw rate (FTA / FGA).</li>
          <li><span className="text-gray-200">Adj O / Adj D</span>: points scored / allowed per 100 possessions.</li>
          <li><span className="text-gray-200">Tempo</span>: possessions per 40 minutes.</li>
          <li><span className="text-gray-200">PPP</span>: points per possession (a rating ÷ 100).</li>
          <li><span className="text-gray-200">Four factors</span>: eFG%, turnover %, OR%, FT rate, each side.</li>
        </ul>
      </CollapsibleCard>

      {/* Roster construction */}
      <CollapsibleCard id="roster" className="mb-4" defaultOpen={false} hint="who is on the floor in 2026–27" title="Roster construction">
        <p className="text-sm text-gray-400 mb-3">
          Every projection partitions last year&apos;s roster plus offseason moves into consistent
          buckets. For each team:
        </p>
        <ul className="text-sm text-gray-400 list-disc pl-5 space-y-1.5 mb-3">
          <li><span className="text-gray-200">Graduated</span>: class is <C>Sr</C> (out of eligibility).</li>
          <li><span className="text-gray-200">Transferred out</span>: matched against <C>transfers/outgoingPlayers.csv</C>.</li>
          <li><span className="text-gray-200">Declared for draft</span>: listed in <C>draft-declarations.csv</C>.</li>
          <li><span className="text-gray-200">Returning</span>: not graduated, transferred, or draft-declared. These anchor the projections.</li>
          <li><span className="text-gray-200">Transferred in</span>: from <C>transfers/incomingPlayers.csv</C>, with old-school BPM/usage.</li>
          <li><span className="text-gray-200">Recruits</span>: the 2026 class with 247 composite ranks.</li>
        </ul>
        <p className="text-[11px] text-gray-600">
          Name matching is case- and punctuation-insensitive, so &quot;A.J. Storr&quot; and &quot;AJ
          Storr&quot; resolve to the same player.
        </p>
      </CollapsibleCard>

      {/* Visual assets */}
      <CollapsibleCard id="assets" className="mb-4" defaultOpen={false} hint="headshots, logos, colors" title="Visual assets">
        <p className="text-sm text-gray-400 mb-3">
          Headshots, logos, and colors are resolved from three JSON maps in <C>/public</C> and served
          straight off ESPN&apos;s CDN, with no images stored in the repo.
        </p>
        <pre className="bg-gray-950 border border-gray-800 rounded-lg p-4 text-sm text-green-300 overflow-x-auto mb-3">
{`headshot = …/headshots/mens-college-basketball/players/full/{espnPlayerId}.png
logo     = …/combiner/i?img=/i/teamlogos/ncaa/500/{espnTeamId}.png&h=400&w=400

ncaa_player_espn_ids.json : { "Player Name": "5044426" }
ncaa_team_espn_ids.json   : { "ABBR": { espnId, espnAbbrev, name } }
ncaa_team_colors.json     : { "ABBR": "#13294B" }`}
        </pre>
        <ul className="text-sm text-gray-400 list-disc pl-5 space-y-1.5">
          <li><span className="text-gray-200">Fallback chain.</span> ESPN headshot → team logo → colored initials.</li>
          <li><span className="text-gray-200">Name matching.</span> Exact first, then diacritic-, punctuation-, and suffix-insensitive.</li>
          <li><span className="text-gray-200">Accent color.</span> Detail-page accents brighten dark navies (Illinois, Penn St) into a legible range.</li>
        </ul>
      </CollapsibleCard>

      {/* Sourcing */}
      <CollapsibleCard id="sourcing" className="mb-4" defaultOpen={false} title="Data &amp; sourcing">
        <ul className="text-sm text-gray-400 list-disc pl-5 space-y-1">
          <li>Player advanced stats &amp; shot splits: BartTorvik team pages, all {BIG10_TEAMS.length} B1G teams (<C>teamstat/*_teamstat.csv</C>).</li>
          <li>Per-game four factors, tempo, Adj O/D, results: BartTorvik game logs, 2025–26 (<C>gamestat/*_gamestat_2026.csv</C>).</li>
          <li>Transfer portal in/out: <C>transfers/incomingPlayers.csv</C> and <C>transfers/outgoingPlayers.csv</C>.</li>
          <li>NBA draft declarations: <C>draft-declarations.csv</C>.</li>
          <li>2026 Big Ten commitments &amp; 247 composite ranks: <C>bigten_2026_commits.csv</C>.</li>
          <li>Recruit-prior training data: RSCI top-100 classes 2017–2025 joined to every D1 freshman season 2018–2026 → <C>freshman-fit.json</C>.</li>
          <li>Freshman scouting bios: 247Sports written evaluations, scraped to <C>recruit-bios.json</C> and mapped to <C>recruit-scout.json</C>.</li>
          <li>Team quality for the live translation: BartTorvik T-Rank (<C>trank_2026.csv</C>).</li>
          <li>Translation training data: every D1 player-season 2018–2026 mined for D1→D1 transfers → <C>translation-fit.json</C>.</li>
          <li>Returner-aging training data: the same seasons mined for same-school consecutive years → <C>aging-fit.json</C>.</li>
          <li>Offensive-identity (λ) training data: the same seasons with team eFG% reconstructed and regressed year-over-year → <C>identity-fit.json</C>.</li>
          <li>ESPN ids &amp; colors: <C>ncaa_player_espn_ids.json</C>, <C>ncaa_team_espn_ids.json</C>, <C>ncaa_team_colors.json</C>.</li>
          <li>Parsing &amp; models in TypeScript; rendered with Next.js server components, Tailwind v4.</li>
        </ul>
        <p className="text-[11px] text-gray-600 mt-3">
          All ratings reflect the 2025–26 season; projections target 2026–27. Numbers update whenever
          the source CSVs are refreshed and the site is rebuilt.
        </p>
      </CollapsibleCard>
    </main>
  );
}
