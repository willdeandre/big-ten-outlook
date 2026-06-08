import os
import glob
import sqlite3
import pandas as pd

COLUMN_RENAME = {
    "Player":     "num_class",
    "Player.1":   "height",
    "Player.2":   "name",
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
# Load all teamstat CSVs into an in-memory SQLite DB
# ─────────────────────────────────────────────

conn = sqlite3.connect(":memory:")

dfs = []
for path in sorted(glob.glob("teamstat/*_teamstat.csv")):
    team = os.path.basename(path).replace("_teamstat.csv", "").replace("_", " ")
    df = pd.read_csv(path)
    # Rename if CSVs were saved before the column fix
    df = df.rename(columns=COLUMN_RENAME)
    df = df.loc[:, ~df.columns.str.startswith("Unnamed:")]
    df["team"] = team
    df = df[df["name"].notna() & (df["name"] != "")]  # drop totals row
    dfs.append(df)

if not dfs:
    print("[✗] No teamstat/*_teamstat.csv files found. Run scrapers/scrape-teamstat.py first.")
    exit(1)

combined = pd.concat(dfs, ignore_index=True)
combined.to_sql("players", conn, if_exists="replace", index=False)

# ─────────────────────────────────────────────
# SQL query
# ─────────────────────────────────────────────

result = pd.read_sql("""
    SELECT
        team,
        num_class,
        height,
        name,
        min_pct
    FROM players
    WHERE CAST(min_pct AS REAL) >= 20.0
    ORDER BY team, CAST(min_pct AS REAL) DESC
""", conn)

print(f"\n{len(result)} players with min_pct >= 20.0\n")
print(result.to_string(index=False))

result.to_csv("big10_players_min20.csv", index=False)
print("\n[✓] Saved to big10_players_min20.csv")
