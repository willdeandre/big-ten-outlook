"""
gather-outcomes.py — download BartTorvik player seasons for the freshman-outcome model.

The historical recruiting CSV (RSCI top-100, classes 2017–2025) tells us how each
prospect was RANKED but not how they PERFORMED. This script pulls the outcome side:
every D1 player-season from BartTorvik's advanced-stats export, one file per season.

A recruit in class year C plays their freshman season in C+1 (Torvik's year convention:
year=2022 ⇒ the 2021-22 season). So for classes 2017–2025 we need Torvik years 2018–2026.

Endpoint: https://barttorvik.com/getadvstats.php?year=YYYY&csv=1
  - returns ALL players for the season as headerless CSV (no JS/anti-bot challenge)
  - the columns we use (0-based): 0 name, 1 team, 4 Min%, 25 class, 31 year,
    50 BPM, 51 OBPM, 52 DBPM  (verified: OBPM+DBPM == BPM)

Output: data/recruiting/outcomes/torvik_YYYY.csv (one per year)
"""

import os
import time
import random
import sys
import subprocess

YEARS = list(range(2018, 2027))  # 2018..2026 → freshman seasons for classes 2017..2025
URL = "https://barttorvik.com/getadvstats.php?year={year}&csv=1"
OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "outcomes")
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"


def fetch(year: int) -> bytes:
    # urllib hits macOS cert issues; curl is already proven against this host.
    return subprocess.run(
        ["curl", "-sS", "-A", UA, "--max-time", "45", URL.format(year=year)],
        capture_output=True, check=True,
    ).stdout


def main() -> int:
    os.makedirs(OUT_DIR, exist_ok=True)
    for i, year in enumerate(YEARS):
        out = os.path.join(OUT_DIR, f"torvik_{year}.csv")
        if os.path.exists(out) and os.path.getsize(out) > 100_000:
            print(f"  [skip] {year} already present ({os.path.getsize(out):,} bytes)")
            continue
        try:
            data = fetch(year)
        except Exception as e:
            print(f"  [!] {year} failed: {e}")
            return 1
        if b"Verifying your browser" in data[:500] or len(data) < 50_000:
            print(f"  [!] {year} returned a challenge / short body ({len(data)} bytes)")
            return 1
        with open(out, "wb") as f:
            f.write(data)
        rows = data.count(b"\n")
        print(f"  [ok] {year}: {len(data):,} bytes, ~{rows:,} players → {out}")
        if i < len(YEARS) - 1:
            time.sleep(random.uniform(1.5, 3.5))  # be polite
    return 0


if __name__ == "__main__":
    sys.exit(main())
