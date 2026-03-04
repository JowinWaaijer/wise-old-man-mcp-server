import { z } from "zod/v4";

export const usernameSchema = z
  .string()
  .min(1)
  .max(12)
  .describe("OSRS username (1-12 characters)");

export const periodSchema = z.enum([
  "five_min",
  "day",
  "week",
  "month",
  "year",
]);

export const playerTypeSchema = z.enum([
  "unknown",
  "regular",
  "ironman",
  "hardcore",
  "ultimate",
]);

export const playerBuildSchema = z.enum([
  "main",
  "f2p",
  "f2p_lvl3",
  "lvl3",
  "zerker",
  "def1",
  "hp10",
]);

export const efficiencyAlgorithmSchema = z.enum([
  "main",
  "ironman",
  "ultimate",
  "lvl3",
  "f2p",
  "f2p_lvl3",
  "f2p_ironman",
  "f2p_lvl3_ironman",
  "def1",
]);

export const questDifficultySchema = z.enum([
  "Novice",
  "Intermediate",
  "Experienced",
  "Master",
  "Grandmaster",
  "Special",
]);

export const questLengthSchema = z.enum([
  "Very Short",
  "Short",
  "Medium",
  "Long",
  "Very Long",
]);

export const questFilterSchema = z.enum([
  "completed",
  "in_progress",
  "not_started",
]);

// WikiSync types
export interface WikiSyncResponse {
  username: string;
  timestamp: string;
  quests: Record<string, number>; // 0=NOT_STARTED, 1=IN_PROGRESS, 2=FINISHED
  levels: Record<string, number>;
  achievement_diaries: Record<string, Record<string, { complete: boolean; tasks: boolean[] }>>;
  music_tracks: Record<string, boolean>;
  combat_achievements: number[];
  league_tasks: number[];
  collection_log: number[];
  collectionLogItemCount: number | null;
}

// Wiki Bucket quest data
export interface BucketQuest {
  page_name: string;
  official_difficulty?: string;
  official_length?: string;
  description?: string;
  requirements?: string;
  items_required?: string;
  enemies_to_defeat?: string;
  ironman_concerns?: string;
  start_point?: string;
}

// Parsed requirement structures
export interface SkillRequirement {
  skill: string;
  level: number;
}

export interface ParsedRequirements {
  skills: SkillRequirement[];
  quests: string[];
  questPoints: number;
}

export interface XPReward {
  skill: string;
  xp: number;
}

export interface ParsedRewards {
  questPoints: number;
  xpRewards: XPReward[];
  other: string[];
}
