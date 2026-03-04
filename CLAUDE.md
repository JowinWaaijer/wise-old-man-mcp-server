# Wise Old Man MCP Server

MCP server wrapping the [Wise Old Man API](https://docs.wiseoldman.net/api) for OSRS player tracking.

**Published on npm:** `wise-old-man-mcp-server`

## Tech Stack

- **TypeScript** with `@modelcontextprotocol/sdk` (v1), `@wise-old-man/utils` (v4), `zod`
- **Build:** `tsc` → `build/` directory
- **Transport:** stdio (for Claude Code / Claude Desktop)
- **Distribution:** npm (`npx -y wise-old-man-mcp-server`)

## Commands

```bash
npm install          # Install dependencies
npm run build        # Compile TypeScript
npm run dev          # Watch mode
npm publish          # Publish to npm (auto-builds via prepublishOnly)
```

## Project Structure

```
src/
├── index.ts                  # Entry point: server + transport
├── client.ts                 # WOMClient factory (reads WOM_API_KEY env)
├── wiki-client.ts            # WikiSync + Wiki Bucket + Wiki Parse API client
├── wiki-parser.ts            # Wikitext → structured data parsers
├── types.ts                  # Shared Zod schemas + TypeScript interfaces
├── tools/
│   ├── player-tools.ts       # 7 player tools (WOM API)
│   ├── efficiency-tools.ts   # 3 efficiency tools (WOM API)
│   └── quest-tools.ts        # 4 quest tools (Wiki APIs)
└── formatting/
    ├── formatters.ts          # WOM response formatters
    └── quest-formatters.ts    # Quest response formatters
```

## MCP SDK Import Paths (v1)

The SDK is `@modelcontextprotocol/sdk` v1 (the v2 modular packages like `@modelcontextprotocol/server` are not yet published on npm).

```typescript
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod/v4";
```

## Configuration

### Via npm (recommended, works on any device)

Claude Desktop (`claude_desktop_config.json`):
```json
{
  "mcpServers": {
    "wise-old-man": {
      "command": "npx",
      "args": ["-y", "wise-old-man-mcp-server"]
    }
  }
}
```

Claude Code:
```bash
claude mcp add wise-old-man -- npx -y wise-old-man-mcp-server
```

### Via local build (for development)

```json
{
  "mcpServers": {
    "wise-old-man": {
      "command": "node",
      "args": ["/Users/jowinwaaijer/code/wise-old-man-mcp-server/build/index.js"]
    }
  }
}
```

### API Key (optional)

`WOM_API_KEY` env var. Without it: 20 req/60s. With it: 100 req/60s. Add via `"env": { "WOM_API_KEY": "..." }` in the MCP config.

## Testing

```bash
# Verify tools list via JSON-RPC
printf '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"test","version":"1.0.0"}}}\n{"jsonrpc":"2.0","method":"notifications/initialized"}\n{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}\n' | node build/index.js 2>/dev/null

# Live test: search for a player
printf '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"test","version":"1.0.0"}}}\n{"jsonrpc":"2.0","method":"notifications/initialized"}\n{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"search_players","arguments":{"username":"zezima","limit":3}}}\n' | node build/index.js 2>/dev/null
```

## Tool Pattern

Each tool file exports a `register*Tools(server, ...)` function. Tools follow this pattern:
- Input validation via Zod schemas
- API call in try/catch
- Format response with formatter helper
- Return `{ content: [{ type: 'text', text }] }` or `{ ..., isError: true }`

Note: Player/efficiency tools take `(server, client)` (WOM client). Quest tools take only `(server)` since they use module-level wiki-client functions.

## Publishing

The `prepublishOnly` script auto-builds before publish. To release a new version:
1. Update `version` in `package.json`
2. Run `npm publish`

## Tools (14 total)

### WOM Tools (10)

| Tool | WOM Endpoint | Purpose |
|------|-------------|---------|
| `search_players` | `GET /players/search` | Find players by partial username |
| `get_player_details` | `GET /players/:username` | Full stats: skills, bosses, EHP/EHB |
| `update_player` | `POST /players/:username` | Refresh from OSRS hiscores |
| `get_player_gains` | `GET /players/:username/gained` | XP/KC gains over time |
| `get_player_records` | `GET /players/:username/records` | Personal bests |
| `get_player_achievements` | `GET /players/:username/achievements` | Milestones |
| `get_player_snapshot_timeline` | `GET /players/:username/snapshots/timeline` | Historical metric data |
| `get_ehp_rates` | `GET /efficiency/rates?metric=ehp` | XP/hr rates per skill |
| `get_ehb_rates` | `GET /efficiency/rates?metric=ehb` | Kills/hr rates per boss |
| `get_efficiency_leaderboard` | `GET /efficiency/leaderboard` | Global rankings |

### Quest Tools (4)

| Tool | API Source | Purpose |
|------|-----------|---------|
| `get_quest_status` | WikiSync | Quest completion status for a player |
| `get_quest_details` | Wiki Bucket + Parse | Full quest info: requirements, items, rewards |
| `search_quests` | Wiki Bucket | Search/filter quests by name, difficulty, length |
| `get_available_quests` | WikiSync + Wiki Bucket | Find quests a player can start based on stats |

Quest tools use the OSRS Wiki APIs (no WOM API key needed):
- **WikiSync API** (`sync.runescape.wiki`) — Player quest completion, levels, diaries. Requires the WikiSync RuneLite plugin.
- **Wiki Bucket API** (`oldschool.runescape.wiki`) — Structured quest data (requirements, items, enemies).
- **Wiki Parse API** — Quest page wikitext for reward parsing.

## WOM API Notes

- Base URL: `https://api.wiseoldman.net/v2/`
- Rate limit: 20 req/60s (default), 100 req/60s (with API key)
- Player update (`POST /players/:username`): ~60s cooldown per player
- Activities tracked: clue scrolls, minigames (LMS, Soul Wars, etc.), league points, collection log

## Future Improvements

### Additional WOM Endpoints

These WOM API endpoints exist but aren't implemented yet. Add as new tool files in `src/tools/`:

- **Groups** — `GET /groups/:id/members`, `GET /groups/:id/gains`, `GET /groups/:id/records`. Useful for clan/GIM tracking.
- **Competitions** — `GET /competitions/:id`, `GET /competitions/:id/standings`. Useful for tracking XP competitions.
- **Name Changes** — `GET /players/:username/names`. Track RSN history.
- **Deltas/Leaderboards** — `GET /deltas/leaderboard`. Who gained the most this week/month/year.
- **Records Leaderboard** — `GET /records/leaderboard`. Global records (most XP gained in a day, etc.).

### Other Improvements

- **MCP SDK v2 migration** — When `@modelcontextprotocol/server` is published on npm, migrate imports from `@modelcontextprotocol/sdk/server/mcp.js` to `@modelcontextprotocol/server`
- **Prompt templates** — Add MCP prompts (e.g. "analyze my account" that chains get_player_details + get_ehp_rates to produce training recommendations)
- **Resource support** — Expose player profiles as MCP resources for persistent context
- **Caching** — Add in-memory TTL cache for efficiency rates (they rarely change) to reduce API calls
- **More Wiki tools** — `get_optimal_quest_order`, `search_wiki` (general OSRS wiki search for items, monsters, mechanics)
