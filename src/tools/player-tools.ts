import { z } from "zod/v4";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { WOMClient, TimeRangeFilter, Metric, Period } from "@wise-old-man/utils";
import { usernameSchema, periodSchema } from "../types.js";
import {
  formatPlayerList,
  formatPlayerDetails,
  formatPlayerGains,
  formatRecords,
  formatAchievements,
  formatAchievementProgress,
  formatSnapshotTimeline,
} from "../formatting/formatters.js";

function errorResult(message: string) {
  return { content: [{ type: "text" as const, text: message }], isError: true };
}

function textResult(text: string) {
  return { content: [{ type: "text" as const, text }] };
}

export function registerPlayerTools(server: McpServer, client: WOMClient) {
  // 1. Search Players
  server.registerTool(
    "search_players",
    {
      title: "Search OSRS Players",
      description:
        "Search for OSRS players on Wise Old Man by partial username. Returns matching player names, types, and basic stats. Use this to find the correct username before looking up detailed stats.",
      inputSchema: z.object({
        username: z.string().describe("Partial or full OSRS username to search for"),
        limit: z
          .number()
          .int()
          .min(1)
          .max(20)
          .optional()
          .default(5)
          .describe("Max results to return (default: 5)"),
      }),
    },
    async ({ username, limit }) => {
      try {
        const players = await client.players.searchPlayers(username, {
          limit,
        });
        return textResult(formatPlayerList(players));
      } catch (error) {
        return errorResult(
          `Error searching for "${username}": ${error instanceof Error ? error.message : "Unknown error"}`
        );
      }
    }
  );

  // 2. Get Player Details
  server.registerTool(
    "get_player_details",
    {
      title: "Get Player Details",
      description:
        "Get comprehensive details for an OSRS player including all skill levels, experience, boss kill counts, combat level, EHP, EHB, and account type. This is the primary tool for checking a player's current stats.",
      inputSchema: z.object({
        username: usernameSchema,
      }),
    },
    async ({ username }) => {
      try {
        const details = await client.players.getPlayerDetails(username);
        return textResult(formatPlayerDetails(details));
      } catch (error) {
        return errorResult(
          `Error fetching details for "${username}": ${error instanceof Error ? error.message : "Unknown error"}`
        );
      }
    }
  );

  // 3. Update Player
  server.registerTool(
    "update_player",
    {
      title: "Update Player",
      description:
        "Force an update of a player's stats by fetching their latest data from the OSRS hiscores. Use this before checking gains if the player's data might be stale. Returns the updated player details. Note: rate limited to once per ~60 seconds per player.",
      inputSchema: z.object({
        username: usernameSchema,
      }),
    },
    async ({ username }) => {
      try {
        const details = await client.players.updatePlayer(username);
        return textResult(
          `Player "${details.displayName}" updated successfully.\n\n${formatPlayerDetails(details)}`
        );
      } catch (error) {
        return errorResult(
          `Error updating "${username}": ${error instanceof Error ? error.message : "Unknown error"}`
        );
      }
    }
  );

  // 4. Get Player Gains
  server.registerTool(
    "get_player_gains",
    {
      title: "Get Player Gains",
      description:
        "Get experience and kill count gains for a player over a time period. Shows what skills they trained and bosses they killed. Useful for tracking progress and activity. Returns only metrics where gains occurred.",
      inputSchema: z.object({
        username: usernameSchema,
        period: periodSchema
          .optional()
          .describe(
            "Time period for gains (five_min, day, week, month, year). Defaults to 'week' if no date range is provided."
          ),
        startDate: z
          .string()
          .optional()
          .describe(
            "Start date (ISO 8601, e.g. 2024-01-01) for custom date range. Use with endDate instead of period."
          ),
        endDate: z
          .string()
          .optional()
          .describe(
            "End date (ISO 8601, e.g. 2024-01-31) for custom date range. Use with startDate instead of period."
          ),
      }),
    },
    async ({ username, period, startDate, endDate }) => {
      try {
        let filter: TimeRangeFilter;
        if (startDate && endDate) {
          filter = {
            startDate: new Date(startDate),
            endDate: new Date(endDate),
          };
        } else {
          filter = { period: (period ?? "week") as Period };
        }

        const result = await client.players.getPlayerGains(username, filter);
        return textResult(
          formatPlayerGains(result.startsAt, result.endsAt, result.data)
        );
      } catch (error) {
        return errorResult(
          `Error fetching gains for "${username}": ${error instanceof Error ? error.message : "Unknown error"}`
        );
      }
    }
  );

  // 5. Get Player Records
  server.registerTool(
    "get_player_records",
    {
      title: "Get Player Records",
      description:
        "Get a player's personal best records (e.g., most XP gained in a day, most boss kills in a week). Can filter by period and/or metric.",
      inputSchema: z.object({
        username: usernameSchema,
        period: periodSchema
          .optional()
          .describe("Filter records by time period"),
        metric: z
          .string()
          .optional()
          .describe(
            "Filter by specific metric (skill like 'woodcutting', boss like 'zulrah', or activity like 'clue_scrolls_all')"
          ),
      }),
    },
    async ({ username, period, metric }) => {
      try {
        const options: { period?: string; metric?: Metric } = {};
        if (period) options.period = period;
        if (metric) options.metric = metric as Metric;

        const records = await client.players.getPlayerRecords(
          username,
          Object.keys(options).length > 0
            ? (options as { period: string; metric: Metric })
            : undefined
        );
        return textResult(formatRecords(records));
      } catch (error) {
        return errorResult(
          `Error fetching records for "${username}": ${error instanceof Error ? error.message : "Unknown error"}`
        );
      }
    }
  );

  // 6. Get Player Achievements
  server.registerTool(
    "get_player_achievements",
    {
      title: "Get Player Achievements",
      description:
        "Get a player's completed achievements (milestones like 99 in a skill, 1000 boss kills, etc.) and optionally their progress toward upcoming achievements.",
      inputSchema: z.object({
        username: usernameSchema,
        includeProgress: z
          .boolean()
          .optional()
          .default(false)
          .describe(
            "If true, also include progress toward incomplete achievements"
          ),
      }),
    },
    async ({ username, includeProgress }) => {
      try {
        const achievements =
          await client.players.getPlayerAchievements(username);
        let result = formatAchievements(achievements);

        if (includeProgress) {
          const progress =
            await client.players.getPlayerAchievementProgress(username);
          result += "\n\n" + formatAchievementProgress(progress);
        }

        return textResult(result);
      } catch (error) {
        return errorResult(
          `Error fetching achievements for "${username}": ${error instanceof Error ? error.message : "Unknown error"}`
        );
      }
    }
  );

  // 7. Get Player Snapshot Timeline
  server.registerTool(
    "get_player_snapshot_timeline",
    {
      title: "Get Player Snapshot Timeline",
      description:
        "Get the historical timeline of a specific metric for a player (e.g., how their Woodcutting XP or Zulrah kills changed over time). Returns data points with value, rank, and date. Useful for tracking progress over time.",
      inputSchema: z.object({
        username: usernameSchema,
        metric: z
          .string()
          .describe(
            "The metric to track (skill like 'mining', boss like 'vorkath', or 'ehp'/'ehb')"
          ),
        period: periodSchema
          .optional()
          .describe("Time period to cover (five_min, day, week, month, year)"),
        startDate: z
          .string()
          .optional()
          .describe("Start date (ISO 8601) for custom range"),
        endDate: z
          .string()
          .optional()
          .describe("End date (ISO 8601) for custom range"),
      }),
    },
    async ({ username, metric, period, startDate, endDate }) => {
      try {
        let options: TimeRangeFilter | undefined;
        if (startDate && endDate) {
          options = {
            startDate: new Date(startDate),
            endDate: new Date(endDate),
          };
        } else if (period) {
          options = { period: period as Period };
        }

        const data = await client.players.getPlayerSnapshotTimeline(
          username,
          metric as Metric,
          options
        );
        return textResult(formatSnapshotTimeline(data, metric));
      } catch (error) {
        return errorResult(
          `Error fetching timeline for "${username}" (${metric}): ${error instanceof Error ? error.message : "Unknown error"}`
        );
      }
    }
  );
}
