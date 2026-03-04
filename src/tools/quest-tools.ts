import { z } from "zod/v4";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  usernameSchema,
  questDifficultySchema,
  questLengthSchema,
  questFilterSchema,
} from "../types.js";
import type { BucketQuest, ParsedRequirements } from "../types.js";
import * as wiki from "../wiki-client.js";
import { parseRequirements, parseRewards } from "../wiki-parser.js";
import {
  formatQuestStatus,
  formatQuestDetails,
  formatQuestList,
  formatAvailableQuests,
} from "../formatting/quest-formatters.js";

function errorResult(message: string) {
  return { content: [{ type: "text" as const, text: message }], isError: true };
}

function textResult(text: string) {
  return { content: [{ type: "text" as const, text }] };
}

const QUEST_FIELDS = [
  "page_name",
  "official_difficulty",
  "official_length",
  "description",
  "requirements",
  "items_required",
  "enemies_to_defeat",
  "ironman_concerns",
  "start_point",
];

export function registerQuestTools(server: McpServer) {
  // 1. Get Quest Status
  server.registerTool(
    "get_quest_status",
    {
      title: "Get Quest Status",
      description:
        "Get quest completion status for an OSRS player via WikiSync. Shows which quests are completed, in progress, or not started. Requires the player to have the WikiSync RuneLite plugin enabled.",
      inputSchema: z.object({
        username: usernameSchema,
        filter: questFilterSchema
          .optional()
          .describe(
            'Filter quests by status: "completed", "in_progress", or "not_started". If omitted, shows all.'
          ),
      }),
    },
    async ({ username, filter }) => {
      try {
        const data = await wiki.getPlayerSync(username);
        return textResult(formatQuestStatus(data, filter));
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Unknown error";
        if (msg.includes("400") || msg.includes("NO_USER_DATA")) {
          return errorResult(
            `No WikiSync data found for "${username}". The player needs to have the WikiSync RuneLite plugin installed and have logged in at least once.`
          );
        }
        return errorResult(`Error fetching quest status for "${username}": ${msg}`);
      }
    }
  );

  // 2. Get Quest Details
  server.registerTool(
    "get_quest_details",
    {
      title: "Get Quest Details",
      description:
        "Get full details for a specific OSRS quest including requirements, items needed, enemies, rewards (quest points + XP), and more. Data comes from the OSRS Wiki.",
      inputSchema: z.object({
        quest_name: z
          .string()
          .describe(
            'The exact quest name (e.g. "Dragon Slayer I", "Recipe for Disaster"). Use search_quests first if unsure of the exact name.'
          ),
      }),
    },
    async ({ quest_name }) => {
      try {
        // Fetch quest data from bucket
        const quests = await wiki.queryQuests(QUEST_FIELDS, [
          { field: "page_name", value: quest_name },
        ]);

        if (quests.length === 0) {
          return errorResult(
            `Quest "${quest_name}" not found. Use search_quests to find the exact name.`
          );
        }

        const quest = quests[0];
        const requirements = parseRequirements(quest.requirements ?? "");

        // Fetch rewards from page wikitext
        let rewards;
        try {
          const wikitext = await wiki.getQuestPageWikitext(quest_name);
          rewards = parseRewards(wikitext);
        } catch {
          // Rewards are optional — don't fail the whole tool
        }

        return textResult(formatQuestDetails(quest, requirements, rewards));
      } catch (error) {
        return errorResult(
          `Error fetching details for "${quest_name}": ${error instanceof Error ? error.message : "Unknown error"}`
        );
      }
    }
  );

  // 3. Search Quests
  server.registerTool(
    "search_quests",
    {
      title: "Search Quests",
      description:
        "Search and list OSRS quests. Can filter by name, difficulty, and/or length. Data comes from the OSRS Wiki.",
      inputSchema: z.object({
        query: z
          .string()
          .optional()
          .describe(
            'Search term to filter quest names (e.g. "dragon", "recipe"). Omit to list all quests.'
          ),
        difficulty: questDifficultySchema
          .optional()
          .describe("Filter by difficulty: Novice, Intermediate, Experienced, Master, Grandmaster, Special"),
        length: questLengthSchema
          .optional()
          .describe("Filter by length: Very Short, Short, Medium, Long, Very Long"),
        limit: z
          .number()
          .int()
          .min(1)
          .max(50)
          .optional()
          .default(20)
          .describe("Max results (default: 20)"),
      }),
    },
    async ({ query, difficulty, length, limit }) => {
      try {
        const where: { field: string; value: string }[] = [];
        if (difficulty) where.push({ field: "official_difficulty", value: difficulty });
        if (length) where.push({ field: "official_length", value: length });

        let quests = await wiki.queryQuests(
          ["page_name", "official_difficulty", "official_length"],
          where.length > 0 ? where : undefined,
          500,
        );

        // Client-side name filter (bucket API doesn't support LIKE)
        if (query) {
          const q = query.toLowerCase();
          quests = quests.filter((quest) =>
            quest.page_name.toLowerCase().includes(q)
          );
        }

        quests = quests.slice(0, limit);
        return textResult(formatQuestList(quests));
      } catch (error) {
        return errorResult(
          `Error searching quests: ${error instanceof Error ? error.message : "Unknown error"}`
        );
      }
    }
  );

  // 4. Get Available Quests
  server.registerTool(
    "get_available_quests",
    {
      title: "Get Available Quests",
      description:
        "Find quests a player can start but hasn't yet. Combines WikiSync quest completion data with OSRS Wiki quest requirements to show quests where the player meets all skill and quest prerequisites. Requires the WikiSync RuneLite plugin.",
      inputSchema: z.object({
        username: usernameSchema,
        show_close: z
          .boolean()
          .optional()
          .default(false)
          .describe(
            'If true, also show quests the player is within 5 levels of meeting requirements for.'
          ),
      }),
    },
    async ({ username, show_close }) => {
      try {
        // Fetch player data and all quests in parallel
        const [syncData, allQuests] = await Promise.all([
          wiki.getPlayerSync(username),
          wiki.queryQuests(QUEST_FIELDS),
        ]);

        const completedQuests = new Set(
          Object.entries(syncData.quests)
            .filter(([, status]) => status === 2)
            .map(([name]) => name)
        );

        const notStartedQuests = Object.entries(syncData.quests)
          .filter(([, status]) => status === 0)
          .map(([name]) => name);

        const notStartedSet = new Set(notStartedQuests);

        // Normalize WikiSync skill names to lowercase for matching
        const playerLevels: Record<string, number> = {};
        for (const [skill, level] of Object.entries(syncData.levels)) {
          playerLevels[skill.toLowerCase()] = level;
        }

        const available: { quest: BucketQuest; requirements: ParsedRequirements }[] = [];
        const almostReady: { quest: BucketQuest; requirements: ParsedRequirements; missing: string[] }[] = [];

        for (const quest of allQuests) {
          // Only consider quests that are not started
          if (!notStartedSet.has(quest.page_name)) continue;

          const reqs = parseRequirements(quest.requirements ?? "");
          const missing: string[] = [];
          let isClose = true;

          // Check skill requirements
          for (const sr of reqs.skills) {
            const playerLevel = playerLevels[sr.skill.toLowerCase()] ?? 1;
            if (playerLevel < sr.level) {
              const diff = sr.level - playerLevel;
              missing.push(`${sr.skill} ${playerLevel}/${sr.level}`);
              if (diff > 5) isClose = false;
            }
          }

          // Check quest prerequisites
          for (const prereq of reqs.quests) {
            if (!completedQuests.has(prereq)) {
              missing.push(`Quest: ${prereq}`);
              isClose = false; // Quest prereqs aren't "close"
            }
          }

          if (missing.length === 0) {
            available.push({ quest, requirements: reqs });
          } else if (show_close && isClose) {
            almostReady.push({ quest, requirements: reqs, missing });
          }
        }

        // Sort by difficulty
        const diffOrder: Record<string, number> = {
          Novice: 0, Intermediate: 1, Experienced: 2, Master: 3, Grandmaster: 4, Special: 5,
        };
        available.sort((a, b) =>
          (diffOrder[a.quest.official_difficulty ?? ""] ?? 9) -
          (diffOrder[b.quest.official_difficulty ?? ""] ?? 9)
        );
        almostReady?.sort((a, b) =>
          (diffOrder[a.quest.official_difficulty ?? ""] ?? 9) -
          (diffOrder[b.quest.official_difficulty ?? ""] ?? 9)
        );

        return textResult(
          formatAvailableQuests(available, show_close ? almostReady : undefined)
        );
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Unknown error";
        if (msg.includes("400") || msg.includes("NO_USER_DATA")) {
          return errorResult(
            `No WikiSync data found for "${username}". The player needs to have the WikiSync RuneLite plugin installed and have logged in at least once.`
          );
        }
        return errorResult(`Error finding available quests for "${username}": ${msg}`);
      }
    }
  );
}
