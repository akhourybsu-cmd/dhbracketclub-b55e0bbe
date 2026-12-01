"""Reduce two offline nflverse CSVs to compatible 2024 regular-season benchmarks.

Usage: python scripts/reference-call-sheet.py games.csv stats_team_week_2024.csv
URLs and input file hashes are recorded in the output. No external calls at runtime.
"""
import csv
import hashlib
import json
from pathlib import Path
import statistics
import sys

games_file, teams_file = map(Path, sys.argv[1:3])

def records(path):
    with path.open(newline="", encoding="utf8") as f:
        return list(csv.DictReader(f))

games = [row for row in records(games_file) if row["season"] == "2024" and row["game_type"] == "REG"]
teams = [row for row in records(teams_file) if row["season"] == "2024" and row["season_type"] == "REG"]
assert len(games) == 272 and len(teams) == 544
assert {g["game_id"] for g in games} == {t["game_id"] for t in teams}

def total(key):
    return sum(int(row[key] or 0) for row in teams)

scores = [int(row[side+"_score"]) for row in games for side in ("home", "away")]
attempts, sacks, carries = map(total, ("attempts", "sacks_suffered", "carries"))
plays = attempts + sacks + carries
output = {
    "source": "nflverse schedule and team weekly statistics, 2024 regular season",
    "sources": [
        {"url":"https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv","sha256":hashlib.sha256(games_file.read_bytes()).hexdigest()},
        {"url":"https://github.com/nflverse/nflverse-data/releases/download/stats_team/stats_team_week_2024.csv","sha256":hashlib.sha256(teams_file.read_bytes()).hexdigest()}
    ],
    "games":len(games),"teamGames":len(teams),
    "pointsPerTeamGame":round(statistics.mean(scores),3),
    "offensivePlaysPerTeamGame":round(plays/len(teams),3),
    "netYardsPerOffensivePlay":round((total("rushing_yards")+total("passing_yards")+total("sack_yards_lost"))/plays,3),
    "completionPerAttempt":round(total("completions")/attempts,4),
    "sackPerAttemptOrSack":round(sacks/(attempts+sacks),4),
    "carriesPerOffensivePlay":round(carries/plays,4),
    "shutoutTeamGames":scores.count(0),
    "oneScoreGames":sum(abs(int(g["home_score"])-int(g["away_score"]))<=8 for g in games),
    "gamesWithMarginAtLeast28":sum(abs(int(g["home_score"])-int(g["away_score"]))>=28 for g in games),
    "definitions":"Offensive plays = recorded carries + pass attempts + sacks. Net yards include signed sack yards lost. Scores include all phases. Ties are within one score. The reference includes mixed weather and actual professional rosters."
}
print(json.dumps(output, indent=2))
