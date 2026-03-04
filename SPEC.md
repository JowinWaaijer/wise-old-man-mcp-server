# Wise Old Man MCP Server - Specification

## Overview

MCP server that wraps the [Wise Old Man API](https://docs.wiseoldman.net/api) and [OSRS Wiki](https://oldschool.runescape.wiki/) APIs to enable LLMs to retrieve OSRS player stats, track quests, update player data, and use efficiency rates to recommend training methods.

## API Details

| Property | Value |
|----------|-------|
| Base URL | `https://api.wiseoldman.net/v2/` |
| Auth | Optional API key via `WOM_API_KEY` env var |
| Rate Limit | 20 req/60s (default), 100 req/60s (with key) |
| Response Format | JSON |

### OSRS Wiki APIs (Quest Tools)

| Property | Value |
|----------|-------|
| WikiSync API | `https://sync.runescape.wiki/runelite/player/{username}/STANDARD` |
| Wiki Bucket API | `https://oldschool.runescape.wiki/api.php?action=bucket` |
| Wiki Parse API | `https://oldschool.runescape.wiki/api.php?action=parse` |
| Auth | None (User-Agent header required) |
| WikiSync Requirement | Player must have the WikiSync RuneLite plugin installed |

## Tools (14 total)

### Player Tools (7)

### 1. `search_players`

Search for OSRS players by partial username.

| Field | Value |
|-------|-------|
| WOM Endpoint | `GET /players/search` |
| Inputs | `username` (string, required), `limit` (int 1-20, default 5) |
| Output | List of matching players with name, type, XP, EHP, EHB |

### 2. `get_player_details`

Get full player stats including skills, bosses, combat level, efficiency metrics.

| Field | Value |
|-------|-------|
| WOM Endpoint | `GET /players/:username` |
| Inputs | `username` (string 1-12 chars, required) |
| Output | Complete player profile: all 25 skills (level, XP, rank), non-zero boss kills, activities, EHP/EHB/TTM/TT200M |

### 3. `update_player`

Force-refresh player data from OSRS hiscores.

| Field | Value |
|-------|-------|
| WOM Endpoint | `POST /players/:username` |
| Inputs | `username` (string 1-12 chars, required) |
| Output | Updated player details (same format as `get_player_details`) |
| Rate Limit | ~60 seconds cooldown per player |

### 4. `get_player_gains`

Get XP and kill count gains over a time period.

| Field | Value |
|-------|-------|
| WOM Endpoint | `GET /players/:username/gained` |
| Inputs | `username` (required), `period` (five_min/day/week/month/year, optional, default week), `startDate` (ISO 8601, optional), `endDate` (ISO 8601, optional) |
| Output | Non-zero gains only: skill XP gains with level changes, boss kill gains, activity score gains. Includes EHP/EHB deltas. |
| Notes | Use `period` OR `startDate`+`endDate`, not both |

### 5. `get_player_records`

Get personal best records (most gained in a period).

| Field | Value |
|-------|-------|
| WOM Endpoint | `GET /players/:username/records` |
| Inputs | `username` (required), `period` (optional), `metric` (optional, e.g. 'woodcutting', 'zulrah') |
| Output | List of records with metric, period, value, and date |

### 6. `get_player_achievements`

Get completed achievements and optionally progress toward upcoming ones.

| Field | Value |
|-------|-------|
| WOM Endpoint | `GET /players/:username/achievements` + `GET /players/:username/achievements/progress` |
| Inputs | `username` (required), `includeProgress` (boolean, default false) |
| Output | Completed achievements list. If `includeProgress=true`, also includes top 20 closest incomplete achievements with percentage. |

### 7. `get_player_snapshot_timeline`

Get historical data for a specific metric over time.

| Field | Value |
|-------|-------|
| WOM Endpoint | `GET /players/:username/snapshots/timeline` |
| Inputs | `username` (required), `metric` (required, e.g. 'mining', 'vorkath', 'ehp'), `period` (optional), `startDate` (optional), `endDate` (optional) |
| Output | List of data points (date, value, rank) |

### Efficiency Tools (3)

### 8. `get_ehp_rates`

Get Efficient Hours Played rates (best XP/hr methods per skill).

| Field | Value |
|-------|-------|
| WOM Endpoint | `GET /efficiency/rates?metric=ehp` |
| Inputs | `algorithmType` (main/ironman/ultimate/lvl3/f2p/f2p_lvl3/f2p_ironman/f2p_lvl3_ironman/def1, default 'main') |
| Output | Per-skill breakdown: XP thresholds, XP/hr rates, method descriptions, bonus skill interactions |

### 9. `get_ehb_rates`

Get Efficient Hours Bossed rates (expected kills/hr per boss).

| Field | Value |
|-------|-------|
| WOM Endpoint | `GET /efficiency/rates?metric=ehb` |
| Inputs | `algorithmType` (same enum as above, default 'main') |
| Output | Per-boss kills/hr rates |

### 10. `get_efficiency_leaderboard`

Get global efficiency rankings.

| Field | Value |
|-------|-------|
| WOM Endpoint | `GET /efficiency/leaderboard` |
| Inputs | `metric` (ehp/ehb/ehp+ehb, required), `playerType` (optional), `playerBuild` (optional), `country` (optional), `limit` (1-50, default 20) |
| Output | Ranked player list with EHP, EHB, total XP |

### Quest Tools (4)

### 11. `get_quest_status`

Get quest completion status for a player via WikiSync.

| Field | Value |
|-------|-------|
| API | WikiSync `GET /runelite/player/{username}/STANDARD` |
| Inputs | `username` (string 1-12 chars, required), `filter` (optional: "completed", "in_progress", "not_started") |
| Output | Summary counts (completed/in_progress/not_started) + filtered quest list |
| Notes | Requires the player to have the WikiSync RuneLite plugin installed |

### 12. `get_quest_details`

Get full details for a specific quest including requirements, items, enemies, and rewards.

| Field | Value |
|-------|-------|
| API | Wiki Bucket (`quest` bucket) + Wiki Parse (for rewards template) |
| Inputs | `quest_name` (string, required) |
| Output | Difficulty, length, description, start point, parsed skill requirements, quest prerequisites, items needed, enemies to defeat, ironman concerns, quest points, XP rewards |
| Notes | Use `search_quests` first if unsure of the exact quest name |

### 13. `search_quests`

Search and list quests with optional filters.

| Field | Value |
|-------|-------|
| API | Wiki Bucket (`quest` bucket with where clauses) |
| Inputs | `query` (optional string), `difficulty` (optional: Novice/Intermediate/Experienced/Master/Grandmaster/Special), `length` (optional: Very Short/Short/Medium/Long/Very Long), `limit` (int 1-50, default 20) |
| Output | Matching quests with name, difficulty, length |

### 14. `get_available_quests`

Find quests a player can start but hasn't yet, based on their stats and completed quests.

| Field | Value |
|-------|-------|
| API | WikiSync (completion + levels) + Wiki Bucket (all quest requirements) |
| Inputs | `username` (string 1-12 chars, required), `show_close` (boolean, default false) |
| Output | "Ready to start" quests (meets all requirements, not started) + optionally "Almost ready" quests (within 5 levels of meeting requirements) |
| Notes | Cross-references WikiSync quest/skill data with Wiki requirement parsing. Requires WikiSync RuneLite plugin. |

## Error Handling

All tools wrap API calls in try/catch. Errors return:
```json
{
  "content": [{ "type": "text", "text": "Error message here" }],
  "isError": true
}
```

Common errors:
- **404**: Player not found (not tracked by WOM yet → suggest `update_player`)
- **429**: Rate limited (too many requests → wait and retry)
- **400**: Bad request (invalid parameters)

## Response Formatting

Responses are formatted as compact readable text, not raw JSON:
- **Skills**: Table with name, level, XP, rank
- **Bosses**: Only non-zero kill counts shown
- **Gains**: Only non-zero gains shown, with EHP/EHB deltas
- **EHP rates**: Grouped by skill with XP thresholds and method descriptions

This minimizes LLM context window usage while preserving all relevant information.

## Enums Reference

### Period
`five_min`, `day`, `week`, `month`, `year`

### PlayerType
`unknown`, `regular`, `ironman`, `hardcore`, `ultimate`

### PlayerBuild
`main`, `f2p`, `f2p_lvl3`, `lvl3`, `zerker`, `def1`, `hp10`

### EfficiencyAlgorithmType
`main`, `ironman`, `ultimate`, `lvl3`, `f2p`, `f2p_lvl3`, `f2p_ironman`, `f2p_lvl3_ironman`, `def1`

### QuestDifficulty
`Novice`, `Intermediate`, `Experienced`, `Master`, `Grandmaster`, `Special`

### QuestLength
`Very Short`, `Short`, `Medium`, `Long`, `Very Long`

### QuestFilter
`completed`, `in_progress`, `not_started`

### Skills (25)
`overall`, `attack`, `defence`, `strength`, `hitpoints`, `ranged`, `prayer`, `magic`, `cooking`, `woodcutting`, `fletching`, `fishing`, `firemaking`, `crafting`, `smithing`, `mining`, `herblore`, `agility`, `thieving`, `slayer`, `farming`, `runecrafting`, `hunter`, `construction`, `sailing`

### Activities (16)
`league_points`, `bounty_hunter_hunter`, `bounty_hunter_rogue`, `clue_scrolls_all`, `clue_scrolls_beginner`, `clue_scrolls_easy`, `clue_scrolls_medium`, `clue_scrolls_hard`, `clue_scrolls_elite`, `clue_scrolls_master`, `last_man_standing`, `pvp_arena`, `soul_wars_zeal`, `guardians_of_the_rift`, `colosseum_glory`, `collections_logged`
