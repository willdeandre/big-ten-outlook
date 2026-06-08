import os
import time
import random
from io import StringIO
from urllib.parse import quote_plus

import pandas as pd
from playwright.sync_api import sync_playwright, TimeoutError as PWTimeout

# ─────────────────────────────────────────────
# CONFIG
# ─────────────────────────────────────────────

YEAR = 2026

# this scraper lives in data/scrapers/; its CSVs live in data/teamstat/
OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "teamstat")
os.makedirs(OUT_DIR, exist_ok=True)

BIG10_TEAMS = [
    "Illinois",
    "Indiana",
    "Iowa",
    "Maryland",
    "Michigan",
    "Michigan St.",
    "Minnesota",
    "Nebraska",
    "Northwestern",
    "Ohio St.",
    "Oregon",
    "Penn St.",
    "Purdue",
    "Rutgers",
    "UCLA",
    "USC",
    "Washington",
    "Wisconsin",
]

URL_TEMPLATE = "https://barttorvik.com/team.php?team={team}"

# CSV columns are shifted by one because the scraped table's "Player" group
# spans 3 cells (num_class, height, name) before the first stat column (min_pct).
# pandas assigns the raw HTML header names one position to the right of reality.
COLUMN_RENAME = {
    "Player":     "num_class",   # e.g. "#2 Sr"
    "Player.1":   "height",      # e.g. "6-3"
    "Player.2":   "name",        # e.g. "Nick Boyd"
    "Player.3":   "min_pct",
    "Min%":       "prpg",
    "PRPG!":      "bpm",
    "BPM":        "obpm",
    "OBPM":       "dbpm",
    "DBPM":       "ortg",
    "ORtg":       "usg",
    "Usg":        "efg",
    "eFG":        "ts",
    "TS":         "or_pct",
    "OR":         "dr_pct",
    "DR":         "ast",
    "Ast":        "to_pct",
    "TO":         "blk",
    "Blk":        "stl",
    "Stl":        "ftr",
    "FTR":        "dunks",
    "Dunks":      "dunks_pct",
    "Dunks.1":    "close2",
    "Close 2":    "close2_pct",
    "Close 2.1":  "far2",
    "Far 2":      "far2_pct",
    "Far 2.1":    "ft",
    "FT":         "ft_pct",
    "FT.1":       "two_p",
    "2P":         "two_p_pct",
    "2P.1":       "three_p",
    "3P":         "three_p_pct",
}

# ─────────────────────────────────────────────
# HELPERS
# ─────────────────────────────────────────────

def build_url(team: str) -> str:
    return URL_TEMPLATE.format(team=quote_plus(team))


def human_delay(lo=1.5, hi=3.5):
    time.sleep(random.uniform(lo, hi))


def random_scroll(page):
    for _ in range(random.randint(2, 4)):
        page.mouse.wheel(0, random.randint(200, 600))
        time.sleep(random.uniform(0.3, 0.8))


def flatten_columns(df: pd.DataFrame) -> pd.DataFrame:
    """Flatten MultiIndex columns from pd.read_html into single strings."""
    if not isinstance(df.columns, pd.MultiIndex):
        return df
    flat = []
    seen: dict[str, int] = {}
    for parts in df.columns:
        clean = [str(p) for p in parts if not str(p).startswith("Unnamed:")]
        name = " ".join(clean).strip() if clean else ""
        if name in seen:
            seen[name] += 1
            name = f"{name}_{seen[name]}"
        else:
            seen[name] = 1
        flat.append(name)
    df.columns = flat
    return df


def extract_last_table(page) -> pd.DataFrame | None:
    """Parse all tables via pd.read_html and return the last one."""
    html = page.content()
    try:
        all_dfs = pd.read_html(StringIO(html))
    except Exception as e:
        print(f"  [!] pd.read_html failed: {e}")
        return None

    print(f"  Found {len(all_dfs)} table(s)")
    for i, d in enumerate(all_dfs):
        print(f"    table[{i}]: {d.shape[0]} rows × {d.shape[1]} cols")

    if not all_dfs:
        return None

    df = flatten_columns(all_dfs[-1])
    df = df.rename(columns=COLUMN_RENAME)
    # Drop the trailing unnamed/empty columns barttorvik appends
    df = df.loc[:, ~df.columns.str.startswith("Unnamed:")]
    return df


def scrape_team(page, team: str, retries: int = 3) -> pd.DataFrame | None:
    url = build_url(team)
    for attempt in range(1, retries + 1):
        try:
            human_delay(2.0, 4.5)
            page.goto(url, wait_until="domcontentloaded", timeout=30_000)
            human_delay(2.0, 3.5)

            try:
                page.wait_for_selector("table", timeout=15_000)
            except PWTimeout:
                print(f"  [!] Table timeout on attempt {attempt}")

            random_scroll(page)
            human_delay(1.0, 2.0)

            df = extract_last_table(page)
            if df is not None and len(df) > 0:
                return df
            print(f"  [!] Empty result on attempt {attempt}")

        except Exception as e:
            print(f"  [✗] Error on attempt {attempt}: {e}")

        backoff = (2 ** attempt) + random.uniform(0, 2)
        print(f"  Retrying in {backoff:.1f}s...")
        time.sleep(backoff)

    return None


# ─────────────────────────────────────────────
# MAIN
# ─────────────────────────────────────────────

def main():
    results: dict[str, str] = {}

    with sync_playwright() as p:
        browser = p.chromium.launch(
            headless=False,
            args=["--disable-blink-features=AutomationControlled", "--start-maximized"],
        )
        context = browser.new_context(
            viewport={"width": 1440, "height": 900},
            user_agent=(
                "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
                "AppleWebKit/537.36 (KHTML, like Gecko) "
                "Chrome/124.0.0.0 Safari/537.36"
            ),
            locale="en-US",
            timezone_id="America/Chicago",
        )
        context.add_init_script(
            "Object.defineProperty(navigator, 'webdriver', {get: () => undefined})"
        )
        page = context.new_page()

        for team in BIG10_TEAMS:
            print(f"\n{'─'*40}")
            print(f"→ {team}")
            df = scrape_team(page, team)
            if df is not None and len(df) > 0:
                fname = f"{team.replace(' ', '_').replace('.', '')}_teamstat.csv"
                out = os.path.join(OUT_DIR, fname)
                df.to_csv(out, index=False)
                results[team] = f"✓  {len(df)} rows  →  {out}"
                print(f"  [✓] {len(df)} rows saved to {fname}")
            else:
                results[team] = "✗  FAILED"
                print(f"  [✗] FAILED")

        browser.close()

    # ── Summary ──
    print(f"\n{'═'*40}")
    print(f"RESULTS  (teamstat)")
    print(f"{'═'*40}")
    ok   = [t for t, v in results.items() if v.startswith("✓")]
    fail = [t for t, v in results.items() if v.startswith("✗")]
    for team in BIG10_TEAMS:
        print(f"  {team:<20}  {results[team]}")
    print(f"{'─'*40}")
    print(f"  Succeeded: {len(ok)}/{len(BIG10_TEAMS)}")
    if fail:
        print(f"  Failed:    {', '.join(fail)}")
    print(f"{'═'*40}")


if __name__ == "__main__":
    main()
