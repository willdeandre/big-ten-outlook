"""
gather-teamresults.py — download BartTorvik team results 2018–2026.

For the competition-translation experiment we need, per team-season, the quality of
the OPPONENTS that team faced — "Opp OE" (offenses faced) and "Opp DE" (defenses
faced), the same fields lib/value.ts uses for the current year out of trank_2026.csv.

Endpoint: https://barttorvik.com/{year}_team_results.csv
  - full team table, no JS challenge, same columns as trank_2026.csv
  - we only read: team, conf, adjoe, adjde, "Opp OE", "Opp DE"

Output: data/fit/translation/teamresults_YYYY.csv (one per year)
"""

import os
import time
import random
import sys
import subprocess

YEARS = list(range(2018, 2027))
URL = "https://barttorvik.com/{year}_team_results.csv"
OUT_DIR = os.path.dirname(os.path.abspath(__file__))
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"


def fetch(year: int) -> bytes:
    return subprocess.run(
        ["curl", "-sS", "-A", UA, "--max-time", "45", URL.format(year=year)],
        capture_output=True, check=True,
    ).stdout


def main() -> int:
    for i, year in enumerate(YEARS):
        out = os.path.join(OUT_DIR, f"teamresults_{year}.csv")
        if os.path.exists(out) and os.path.getsize(out) > 10_000:
            print(f"  [skip] {year} present ({os.path.getsize(out):,} bytes)")
            continue
        data = fetch(year)
        if b"Verifying your browser" in data[:500] or len(data) < 5_000:
            print(f"  [!] {year} challenge / short body ({len(data)} bytes)")
            return 1
        with open(out, "wb") as f:
            f.write(data)
        print(f"  [ok] {year}: {len(data):,} bytes, ~{data.count(chr(10).encode()[0])} teams")
        if i < len(YEARS) - 1:
            time.sleep(random.uniform(1.0, 2.5))
    return 0


if __name__ == "__main__":
    sys.exit(main())
