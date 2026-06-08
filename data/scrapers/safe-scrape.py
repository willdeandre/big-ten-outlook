import os
import time
import random
import json
import pandas as pd
from curl_cffi import requests

# this scraper lives in data/scrapers/; its CSVs land in the data/ root
OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")

# ─────────────────────────────────────────────
# CONFIG
# ─────────────────────────────────────────────

SEASON = "2025-26"
SEASON_TYPE = "Regular Season"

TEAMS = {
    "Hawks":        "1610612737",
    "Celtics":      "1610612738",
    "Nets":         "1610612751",
    "Hornets":      "1610612766",
    "Bulls":        "1610612741",
    "Cavaliers":    "1610612739",
    "Mavericks":    "1610612742",
    "Nuggets":      "1610612743",
    "Pistons":      "1610612765",
    "Warriors":     "1610612744",
    "Rockets":      "1610612745",
    "Pacers":       "1610612754",
    "Clippers":     "1610612746",
    "Lakers":       "1610612747",
    "Grizzlies":    "1610612763",
    "Heat":         "1610612748",
    "Bucks":        "1610612749",
    "Timberwolves": "1610612750",
    "Pelicans":     "1610612740",
    "Knicks":       "1610612752",
    "Thunder":      "1610612760",
    "Magic":        "1610612753",
    "76ers":        "1610612755",
    "Suns":         "1610612756",
    "Trail Blazers":"1610612757",
    "Kings":        "1610612758",
    "Spurs":        "1610612759",
    "Raptors":      "1610612761",
    "Jazz":         "1610612762",
    "Wizards":      "1610612764",
}

HEADERS = {
    "Host": "stats.nba.com",
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36",
    "Accept": "application/json, text/plain, */*",
    "Accept-Language": "en-US,en;q=0.9",
    "Accept-Encoding": "gzip, deflate, br",
    "Connection": "keep-alive",
    "Referer": "https://www.nba.com/",
    "Origin": "https://www.nba.com",
    "x-nba-stats-origin": "stats",
    "x-nba-stats-token": "true",
}

# ─────────────────────────────────────────────
# HELPERS
# ─────────────────────────────────────────────

def random_delay():
    """Human-like delay between requests."""
    time.sleep(random.uniform(2.5, 5.0))


def safe_get(url, params, retries=4):
    """GET with retry logic and exponential backoff."""
    for attempt in range(retries):
        try:
            random_delay()
            resp = requests.get(
                url,
                headers=HEADERS,
                params=params,
                impersonate="chrome120",
                timeout=30,
            )
            if resp.status_code == 200:
                return resp.json()
            else:
                print(f"  [!] Status {resp.status_code} on attempt {attempt+1}, retrying...")
        except Exception as e:
            print(f"  [!] Error on attempt {attempt+1}: {e}")
        # Exponential backoff
        time.sleep((2 ** attempt) + random.uniform(0, 2))
    print(f"  [✗] Failed after {retries} attempts: {url}")
    return None


def result_set_to_df(data, index=0):
    """Convert NBA API resultSets response to a DataFrame."""
    rs = data["resultSets"][index]
    return pd.DataFrame(rs["rowSet"], columns=rs["headers"])


# ─────────────────────────────────────────────
# FETCHERS
# ─────────────────────────────────────────────

def get_roster(team_id, team_name):
    """Fetch current roster for a team."""
    print(f"\n→ Fetching roster: {team_name}")
    url = "https://stats.nba.com/stats/commonteamroster"
    params = {
        "TeamID": team_id,
        "Season": SEASON,
    }
    data = safe_get(url, params)
    if data is None:
        return None
    df = result_set_to_df(data, index=0)
    df["TEAM_NAME"] = team_name
    print(f"  [✓] {len(df)} players found")
    return df


def get_player_stats_per_game(team_id, team_name):
    """Fetch per-game stats for all players on a team."""
    print(f"\n→ Fetching per-game stats: {team_name}")
    url = "https://stats.nba.com/stats/leaguedashplayerstats"
    params = {
        "TeamID": team_id,
        "Season": SEASON,
        "SeasonType": SEASON_TYPE,
        "PerMode": "PerGame",
        "MeasureType": "Base",
        "PaceAdjust": "N",
        "PlusMinus": "N",
        "Rank": "N",
        "Outcome": "",
        "Location": "",
        "Month": "0",
        "SeasonSegment": "",
        "DateFrom": "",
        "DateTo": "",
        "OpponentTeamID": "0",
        "VsConference": "",
        "VsDivision": "",
        "GameSegment": "",
        "Period": "0",
        "LastNGames": "0",
        "GameScope": "",
        "PlayerExperience": "",
        "PlayerPosition": "",
        "StarterBench": "",
        "DraftYear": "",
        "DraftPick": "",
        "College": "",
        "Country": "",
        "Height": "",
        "Weight": "",
        "TwoWay": "0",
        "Conference": "",
        "Division": "",
    }
    data = safe_get(url, params)
    if data is None:
        return None
    df = result_set_to_df(data)
    df["TEAM_NAME"] = team_name
    print(f"  [✓] {len(df)} player rows")
    return df


def get_player_stats_advanced(team_id, team_name):
    """Fetch advanced stats for all players on a team."""
    print(f"\n→ Fetching advanced stats: {team_name}")
    url = "https://stats.nba.com/stats/leaguedashplayerstats"
    params = {
        "TeamID": team_id,
        "Season": SEASON,
        "SeasonType": SEASON_TYPE,
        "PerMode": "PerGame",
        "MeasureType": "Advanced",
        "PaceAdjust": "N",
        "PlusMinus": "N",
        "Rank": "N",
        "Outcome": "",
        "Location": "",
        "Month": "0",
        "SeasonSegment": "",
        "DateFrom": "",
        "DateTo": "",
        "OpponentTeamID": "0",
        "VsConference": "",
        "VsDivision": "",
        "GameSegment": "",
        "Period": "0",
        "LastNGames": "0",
        "GameScope": "",
        "PlayerExperience": "",
        "PlayerPosition": "",
        "StarterBench": "",
        "DraftYear": "",
        "DraftPick": "",
        "College": "",
        "Country": "",
        "Height": "",
        "Weight": "",
        "TwoWay": "0",
        "Conference": "",
        "Division": "",
    }
    data = safe_get(url, params)
    if data is None:
        return None
    df = result_set_to_df(data)
    df["TEAM_NAME"] = team_name
    print(f"  [✓] {len(df)} player rows")
    return df


# ─────────────────────────────────────────────
# MAIN
# ─────────────────────────────────────────────

def main():
    all_rosters = []
    all_per_game = []
    all_advanced = []

    for team_name, team_id in TEAMS.items():
        # Roster
        roster = get_roster(team_id, team_name)
        if roster is not None:
            all_rosters.append(roster)

        # Per-game stats
        per_game = get_player_stats_per_game(team_id, team_name)
        if per_game is not None:
            all_per_game.append(per_game)

        # Advanced stats
        advanced = get_player_stats_advanced(team_id, team_name)
        if advanced is not None:
            all_advanced.append(advanced)

    # ── Combine & save ──
    print("\n\n══════════════════════════════")
    print("Saving results...")

    if all_rosters:
        df_rosters = pd.concat(all_rosters, ignore_index=True)
        df_rosters.to_csv(os.path.join(OUT_DIR, "rosters.csv"), index=False)
        print(f"[✓] rosters.csv  ({len(df_rosters)} rows)")

    if all_per_game:
        df_pg = pd.concat(all_per_game, ignore_index=True)
        df_pg.to_csv(os.path.join(OUT_DIR, "player_stats_per_game.csv"), index=False)
        print(f"[✓] player_stats_per_game.csv  ({len(df_pg)} rows)")

    if all_advanced:
        df_adv = pd.concat(all_advanced, ignore_index=True)
        df_adv.to_csv(os.path.join(OUT_DIR, "player_stats_advanced.csv"), index=False)
        print(f"[✓] player_stats_advanced.csv  ({len(df_adv)} rows)")

    print("\nDone! CSVs saved to your working directory.")


if __name__ == "__main__":
    main()
