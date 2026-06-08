# Big Ten 2026-27 Outlook

A roster-intelligence and scouting platform for a college basketball program, built on public data and framed from the University of Illinois' point of view. It forecasts the 2026-27 Big Ten season for all 18 programs: who returns, who arrives, who will actually contribute, and how to defend them.

**Live site:** https://big-ten-outlook.vercel.app

---

## The problem

The transfer portal has made the college offseason chaotic. Rosters turn over so fast that two questions are genuinely hard for a staff to answer:

1. **Opponent prep:** who will actually be good next season on every roster in our league, and how do we game-plan against them?
2. **Roster building:** where should our own program spend its limited effort, the portal or the high school recruiting class?

This tool answers both, on one comparable value scale, for the whole conference.

---

## What it does

- **Projected standings and team pages.** Every Big Ten team gets a projected 2026-27 rating, a projected five-spot depth chart, a projected offensive identity (four factors), and a full incoming/outgoing roster breakdown.
- **One 0-100 value scale.** Returners, transfers, and recruits are all scored on the same distribution, so a portal add, a draft loss, and a freshman can be compared head-to-head.
- **Offseason rankings.** Recruiting class, transfer haul, composite haul, and returning core, each scored with a diminishing-returns curve.
- **Auto-generated scouting cards.** Concrete defensive instructions on every player you will face (returners and transfers from their box-score tendencies, freshmen read from their 247Sports evaluations).
- **GM notes.** A note field on every scouting card so a staff can keep their own observations next to the model's read, saved in the browser.
- **A transparent methodology page.** Every number links back to a full explanation of the model behind it.

---

## The four fitted models

The analytical core is four models, each trained on real historical data and validated on held-out seasons rather than hand-tuned. Three answer "how good will this player be next season?" for the three roster groups; the fourth projects team style.

| Model | Form | Training data | Headline result |
| --- | --- | --- | --- |
| **Recruit prior** (recruits) | `BPM = 8.24 - 1.70 * ln(rank)` | 840 RSCI top-100 freshmen, 2017-2025, matched to actual freshman box scores | Rank explains ~60% of the variance in average freshman BPM per rank tier |
| **Returner aging** (returners) | `BPM_next = alpha(class) + 0.77 * BPM_this` | 10,601 same-school consecutive D1 seasons, 2018-2026 | ~8% lower out-of-sample RMSE than carrying last year's number forward |
| **Competition translation** (transfers) | `projBPM = BPM - k * (opponent-quality gap)` | 3,767 D1-to-D1 transfers, 2018-2026 | Large competition penalties predict worse than no adjustment at all; selection dominates, so a small theory-correct `k = 0.10` is used |
| **Offensive identity** (team) | `z_proj = z_now + lambda * (signal change)`, lambda = 0.35 | 2,837 consecutive D1 team-seasons | Fitted shrinkage (0.35) beats both freezing the factor and the old hand-set 0.6 out of sample |

All three player models converge on one value: `value = round(1 + 99 * Phi(z))`, where `z = 0.7 * z(BPM) + 0.3 * z(Min%)`.

Each model's full derivation, coefficients, and out-of-sample validation live on the in-app `/models` page and in the `data/fit/` and `data/recruiting/` fit scripts.

---

## Data and how it was sourced

Everything is public data, pulled by Python scrapers into CSV/JSON and parsed at build time.

- **BartTorvik** — player box scores and shot-location splits (`data/teamstat/`), game-by-game four factors and ratings (`data/gamestat/`), T-Rank opponent quality for strength-of-schedule translation (`data/trank_2026.csv`), and the historical player-season panels used to fit the models (`data/recruiting/outcomes/torvik_*.csv`, 2018-2026).
- **247Sports** — 2026 commitments and Composite ranks (`data/recruiting/bigten_2026_commits.csv`) and the written scouting evaluations used for freshman scouting cards (`data/recruiting/recruit-bios.json`).
- **RSCI** — nine years of top-100 recruiting classes (2017-2025), joined to actual freshman outcomes to fit the recruit prior.
- **Transfer portal and NBA draft** — incoming/outgoing portal lists (`data/transfers/`) and draft declarations (`data/draft-declarations.csv`).
- **ESPN** — player headshots, team logos, and team colors (the JSON id maps in `public/`), served straight off ESPN's CDN.

---

## Tech stack

- **Next.js 16** (App Router) with **React 19** and **TypeScript**
- **Tailwind CSS v4** for styling
- **PapaParse** for CSV parsing
- All roster math is computed in **TypeScript at build time** (static site generation): no database, no live API calls at request time. The build generates ~390 static pages, including a page for every team and every player.
- The four predictive models are fit in **Python** (NumPy/SciPy); the scripts live alongside their outputs and are not run during the web build.

---

## Project structure

```
app/                 Next.js routes (home, teams/[team], players/[slug], rankings, models)
components/           UI + interactive client components (ScoutNotes, CollapsibleCard, Avatar, ...)
lib/                 Core logic: models.ts, value.ts, data.ts, stats.ts, recruit-scout.ts, assets.ts
data/                Source CSV/JSON and the Python fit scripts
  fit/               Model fitting (aging, translation, identity) + fitted JSON outputs
  recruiting/        Recruit prior fit, commits, 247 bios, historical outcomes
  teamstat/ gamestat/ transfers/   BartTorvik exports and portal data
public/              ESPN id/color maps, favicon (Illinois logo)
```

---

## Run it locally

```bash
npm install
npm run dev      # http://localhost:3000
```

To produce a production build:

```bash
npm run build
npm run start
```

Re-fitting a model (optional, requires Python with NumPy/SciPy):

```bash
python data/recruiting/fit-freshman.py
python data/fit/aging/fit-aging.py
python data/fit/translation/fit-translation.py
python data/fit/identity/fit-identity.py
```

Each writes a JSON file that the TypeScript layer imports, so a refit updates the site on the next build.
