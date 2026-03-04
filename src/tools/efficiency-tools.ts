import { z } from "zod/v4";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { WOMClient, PlayerType, PlayerBuild, Country } from "@wise-old-man/utils";
import { EfficiencyAlgorithmType } from "@wise-old-man/utils";
import { efficiencyAlgorithmSchema, playerTypeSchema, playerBuildSchema } from "../types.js";
import {
  formatEHPRates,
  formatEHBRates,
  formatLeaderboard,
} from "../formatting/formatters.js";

function errorResult(message: string) {
  return { content: [{ type: "text" as const, text: message }], isError: true };
}

function textResult(text: string) {
  return { content: [{ type: "text" as const, text }] };
}

export function registerEfficiencyTools(server: McpServer, client: WOMClient) {
  // 8. Get EHP Rates
  server.registerTool(
    "get_ehp_rates",
    {
      title: "Get EHP Rates",
      description:
        "Get the Efficient Hours Played (EHP) rates for all skills. Shows the best XP/hour training methods for each skill at different experience thresholds, based on the Wise Old Man efficiency algorithm. Use this to recommend optimal training methods or calculate how long a skill goal will take.",
      inputSchema: z.object({
        algorithmType: efficiencyAlgorithmSchema
          .optional()
          .default("main")
          .describe(
            "Efficiency algorithm type (main, ironman, ultimate, lvl3, f2p, f2p_lvl3, f2p_ironman, f2p_lvl3_ironman, def1). Defaults to 'main'."
          ),
      }),
    },
    async ({ algorithmType }) => {
      try {
        const rates = await client.efficiency.getEHPRates(
          algorithmType as `${EfficiencyAlgorithmType}`
        );
        return textResult(formatEHPRates(rates));
      } catch (error) {
        return errorResult(
          `Error fetching EHP rates: ${error instanceof Error ? error.message : "Unknown error"}`
        );
      }
    }
  );

  // 9. Get EHB Rates
  server.registerTool(
    "get_ehb_rates",
    {
      title: "Get EHB Rates",
      description:
        "Get the Efficient Hours Bossed (EHB) rates for all bosses. Shows the expected kills per hour for each boss. Use this to evaluate bossing efficiency or estimate time needed for kill count goals.",
      inputSchema: z.object({
        algorithmType: efficiencyAlgorithmSchema
          .optional()
          .default("main")
          .describe(
            "Efficiency algorithm type (main, ironman, ultimate, lvl3, f2p, f2p_lvl3, f2p_ironman, f2p_lvl3_ironman, def1). Defaults to 'main'."
          ),
      }),
    },
    async ({ algorithmType }) => {
      try {
        const rates = await client.efficiency.getEHBRates(
          algorithmType as `${EfficiencyAlgorithmType}`
        );
        return textResult(formatEHBRates(rates));
      } catch (error) {
        return errorResult(
          `Error fetching EHB rates: ${error instanceof Error ? error.message : "Unknown error"}`
        );
      }
    }
  );

  // 10. Get Efficiency Leaderboard
  server.registerTool(
    "get_efficiency_leaderboard",
    {
      title: "Get Efficiency Leaderboard",
      description:
        "Get the global efficiency leaderboard. Ranks players by total EHP (skilling efficiency), EHB (bossing efficiency), or combined EHP+EHB. Can filter by account type, build, and country.",
      inputSchema: z.object({
        metric: z
          .enum(["ehp", "ehb", "ehp+ehb"])
          .describe("Which efficiency metric to rank by"),
        playerType: playerTypeSchema
          .optional()
          .describe(
            "Filter by account type (regular, ironman, hardcore, ultimate)"
          ),
        playerBuild: playerBuildSchema
          .optional()
          .describe(
            "Filter by account build (main, f2p, f2p_lvl3, lvl3, zerker, def1, hp10)"
          ),
        country: z
          .string()
          .optional()
          .describe("Filter by country code (e.g. 'US', 'GB', 'NL')"),
        limit: z
          .number()
          .int()
          .min(1)
          .max(50)
          .optional()
          .default(20)
          .describe("Number of results (default: 20)"),
      }),
    },
    async ({ metric, playerType, playerBuild, country, limit }) => {
      try {
        const filter: {
          metric: string;
          playerType?: PlayerType;
          playerBuild?: PlayerBuild;
          country?: Country;
        } = { metric };

        if (playerType) filter.playerType = playerType as PlayerType;
        if (playerBuild) filter.playerBuild = playerBuild as PlayerBuild;
        if (country) filter.country = country as Country;

        const players = await client.efficiency.getEfficiencyLeaderboards(
          filter as Parameters<typeof client.efficiency.getEfficiencyLeaderboards>[0],
          { limit }
        );
        return textResult(formatLeaderboard(players, metric));
      } catch (error) {
        return errorResult(
          `Error fetching efficiency leaderboard: ${error instanceof Error ? error.message : "Unknown error"}`
        );
      }
    }
  );
}
