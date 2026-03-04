import type {
  WikiSyncResponse,
  BucketQuest,
  ParsedRequirements,
  ParsedRewards,
  SkillRequirement,
} from "../types.js";
import { stripWikitext } from "../wiki-parser.js";

function num(n: number): string {
  return n.toLocaleString("en-US");
}

function pad(s: string, len: number): string {
  return s.padEnd(len);
}

const STATUS_LABELS: Record<number, string> = {
  0: "Not Started",
  1: "In Progress",
  2: "Completed",
};

/**
 * Format quest completion status from WikiSync.
 */
export function formatQuestStatus(
  data: WikiSyncResponse,
  filter?: string,
): string {
  const quests = data.quests;
  const entries = Object.entries(quests).sort(([a], [b]) => a.localeCompare(b));

  const completed = entries.filter(([, v]) => v === 2);
  const inProgress = entries.filter(([, v]) => v === 1);
  const notStarted = entries.filter(([, v]) => v === 0);

  const lines: string[] = [];
  lines.push(`Quest Status for ${data.username} (synced: ${new Date(data.timestamp).toISOString().slice(0, 10)})`);
  lines.push(`Completed: ${completed.length} | In Progress: ${inProgress.length} | Not Started: ${notStarted.length} | Total: ${entries.length}`);

  const filterMap: Record<string, [string, [string, number][]]> = {
    completed: ["Completed", completed],
    in_progress: ["In Progress", inProgress],
    not_started: ["Not Started", notStarted],
  };

  if (filter && filterMap[filter]) {
    const [label, list] = filterMap[filter];
    lines.push("");
    lines.push(`=== ${label} (${list.length}) ===`);
    for (const [name] of list) {
      lines.push(`- ${name}`);
    }
  } else {
    // Show all groups
    if (inProgress.length > 0) {
      lines.push("");
      lines.push(`=== In Progress (${inProgress.length}) ===`);
      for (const [name] of inProgress) {
        lines.push(`- ${name}`);
      }
    }

    lines.push("");
    lines.push(`=== Completed (${completed.length}) ===`);
    for (const [name] of completed) {
      lines.push(`- ${name}`);
    }

    lines.push("");
    lines.push(`=== Not Started (${notStarted.length}) ===`);
    for (const [name] of notStarted) {
      lines.push(`- ${name}`);
    }
  }

  return lines.join("\n");
}

/**
 * Format full quest details from Bucket API + parsed rewards.
 */
export function formatQuestDetails(
  quest: BucketQuest,
  requirements: ParsedRequirements,
  rewards?: ParsedRewards,
): string {
  const lines: string[] = [];

  lines.push(`=== ${quest.page_name} ===`);
  if (quest.official_difficulty) lines.push(`Difficulty: ${quest.official_difficulty}`);
  if (quest.official_length) lines.push(`Length: ${quest.official_length}`);
  if (quest.description) lines.push(`Description: ${stripWikitext(quest.description)}`);
  if (quest.start_point) lines.push(`Start: ${stripWikitext(quest.start_point)}`);

  // Requirements
  if (requirements.skills.length > 0 || requirements.quests.length > 0 || requirements.questPoints > 0) {
    lines.push("");
    lines.push("--- Requirements ---");
    if (requirements.questPoints > 0) {
      lines.push(`Quest Points: ${requirements.questPoints}`);
    }
    for (const s of requirements.skills) {
      lines.push(`${pad(s.skill, 15)} Level ${s.level}`);
    }
    if (requirements.quests.length > 0) {
      lines.push("Quests:");
      for (const q of requirements.quests) {
        lines.push(`  - ${q}`);
      }
    }
  }

  // Items
  if (quest.items_required) {
    lines.push("");
    lines.push("--- Items Required ---");
    lines.push(stripWikitext(quest.items_required));
  }

  // Enemies
  if (quest.enemies_to_defeat) {
    lines.push("");
    lines.push("--- Enemies to Defeat ---");
    lines.push(stripWikitext(quest.enemies_to_defeat));
  }

  // Ironman concerns
  if (quest.ironman_concerns) {
    lines.push("");
    lines.push("--- Ironman Concerns ---");
    lines.push(stripWikitext(quest.ironman_concerns));
  }

  // Rewards
  if (rewards) {
    lines.push("");
    lines.push("--- Rewards ---");
    if (rewards.questPoints > 0) {
      lines.push(`Quest Points: ${rewards.questPoints}`);
    }
    for (const xp of rewards.xpRewards) {
      lines.push(`${pad(xp.skill, 15)} ${num(xp.xp)} XP`);
    }
    if (rewards.other.length > 0) {
      for (const o of rewards.other) {
        lines.push(`- ${o}`);
      }
    }
  }

  return lines.join("\n");
}

/**
 * Format a list of quests from Bucket API.
 */
export function formatQuestList(quests: BucketQuest[]): string {
  if (quests.length === 0) return "No quests found.";

  const lines: string[] = [`Found ${quests.length} quest(s):`, ""];

  for (const q of quests) {
    const diff = q.official_difficulty ? pad(q.official_difficulty, 14) : pad("?", 14);
    const len = q.official_length ?? "?";
    lines.push(`${pad(q.page_name, 45)} ${diff} ${len}`);
  }

  return lines.join("\n");
}

/**
 * Format available quests for a player.
 */
export function formatAvailableQuests(
  available: { quest: BucketQuest; requirements: ParsedRequirements }[],
  almostReady?: { quest: BucketQuest; requirements: ParsedRequirements; missing: string[] }[],
): string {
  const lines: string[] = [];

  lines.push(`=== Ready to Start (${available.length}) ===`);
  if (available.length === 0) {
    lines.push("No new quests available with current stats.");
  } else {
    for (const { quest } of available) {
      const diff = quest.official_difficulty ?? "?";
      const len = quest.official_length ?? "?";
      lines.push(`- ${pad(quest.page_name, 42)} ${pad(diff, 14)} ${len}`);
    }
  }

  if (almostReady && almostReady.length > 0) {
    lines.push("");
    lines.push(`=== Almost Ready (${almostReady.length}) ===`);
    for (const { quest, missing } of almostReady) {
      lines.push(`- ${quest.page_name}`);
      for (const m of missing) {
        lines.push(`    Missing: ${m}`);
      }
    }
  }

  return lines.join("\n");
}
