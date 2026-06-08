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

# this scraper lives in data/scrapers/; its CSVs live in data/gamestat/
OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "gamestat")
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

URL_TEMPLATE = (
    "https://barttorvik.com/gamestat.php"
    "?sIndex=0&year={year}&tvalue={team}&cvalue=All&opcvalue=All"
    "&ovalue=All&minwin=All&mindate=&maxdate=&typev=All&venvalue=All"
    "&minadjo=0&minadjd=200&mintempo=0&minppp=0&minefg=0&mintov=200"
    "&minreb=0&minftr=0&minpppd=200&minefgd=200&mintovd=0&minrebd=200"
    "&minftrd=200&mings=0&mingscript=-100&maxx=100&coach=All&opcoach=All"
    "&adjoSelect=min&adjdSelect=max&tempoSelect=min&pppSelect=min"
    "&efgSelect=min&tovSelect=max&rebSelect=min&ftrSelect=min"
    "&pppdSelect=max&efgdSelect=max&tovdSelect=min&rebdSelect=max"
    "&ftrdSelect=max&gscriptSelect=min&sortToggle=1"
)

# ─────────────────────────────────────────────
# HELPERS
# ─────────────────────────────────────────────

def build_url(team: str) -> str:
    return URL_TEMPLATE.format(year=YEAR, team=quote_plus(team))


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


def extract_table(page) -> pd.DataFrame | None:
    html = page.content()
    try:
        all_dfs = pd.read_html(StringIO(html))
    except Exception as e:
        print(f"  [!] pd.read_html failed: {e}")
        return None

    best = max(all_dfs, key=lambda d: d.shape[1])
    if best.shape[1] < 5:
        print(f"  [!] Widest table only has {best.shape[1]} cols — likely no data.")
        return None

    best = flatten_columns(best)
    return best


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

            df = extract_table(page)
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
    results: dict[str, str] = {}  # team → "ok (N rows)" | "FAILED"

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
                fname = f"{team.replace(' ', '_').replace('.', '')}_gamestat_{YEAR}.csv"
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
    print(f"RESULTS  (year={YEAR})")
    print(f"{'═'*40}")
    ok    = [t for t, v in results.items() if v.startswith("✓")]
    fail  = [t for t, v in results.items() if v.startswith("✗")]
    for team in BIG10_TEAMS:
        print(f"  {team:<20}  {results[team]}")
    print(f"{'─'*40}")
    print(f"  Succeeded: {len(ok)}/{len(BIG10_TEAMS)}")
    if fail:
        print(f"  Failed:    {', '.join(fail)}")
    print(f"{'═'*40}")


if __name__ == "__main__":
    main()
