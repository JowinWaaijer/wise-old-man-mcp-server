import type { ParsedRequirements, ParsedRewards } from "./types.js";

/**
 * Parse quest requirements from wikitext.
 *
 * Handles patterns like:
 *   *53 {{skill|Thieving}}
 *   *{{quest|Desert Treasure I}} or *[[Desert Treasure I]]
 *   *25 [[quest points]]
 */
export function parseRequirements(wikitext: string): ParsedRequirements {
  const skills: { skill: string; level: number }[] = [];
  const quests: string[] = [];
  let questPoints = 0;

  if (!wikitext) return { skills, quests, questPoints };

  const lines = wikitext.split(/\n/);

  for (const line of lines) {
    // Skill requirement: *53 {{skill|Thieving}} or *Level 53 {{skill|Thieving}}
    const skillMatch = line.match(/\*\s*(?:Level\s+)?(\d+)\s*\{\{[Ss]kill\|(\w[\w ]*)\}\}/);
    if (skillMatch) {
      skills.push({ skill: skillMatch[2], level: parseInt(skillMatch[1], 10) });
      continue;
    }

    // Quest prerequisite: *{{quest|Quest Name}} or *[[Quest Name]] (not items/skills)
    const questTemplateMatch = line.match(/\{\{[Qq]uest\|([^}]+)\}\}/);
    if (questTemplateMatch) {
      quests.push(questTemplateMatch[1].trim());
      continue;
    }

    // Wiki link that looks like a quest (capitalized, no "quest points")
    const linkMatch = line.match(/^\*\s*(?:Completion of\s+)?\[\[([^\]|]+)\]\]/);
    if (linkMatch) {
      const name = linkMatch[1].trim();
      // Skip known non-quest links
      if (/quest points?/i.test(name)) {
        const qpMatch = line.match(/(\d+)\s*(?:\[\[)?quest points?/i);
        if (qpMatch) questPoints = parseInt(qpMatch[1], 10);
      } else if (!isItemOrSkill(name)) {
        quests.push(name);
      }
      continue;
    }

    // Quest points: *25 quest points or *25 [[quest points]]
    const qpMatch = line.match(/(\d+)\s*(?:\[\[)?quest points?/i);
    if (qpMatch && !line.match(/\{\{skill/i)) {
      questPoints = parseInt(qpMatch[1], 10);
    }
  }

  return { skills, quests, questPoints };
}

/**
 * Heuristic: is this wiki link name likely an item or skill rather than a quest?
 */
function isItemOrSkill(name: string): boolean {
  const items = /^(rope|coins?|bucket|axe|pickaxe|hammer|chisel|knife|tinderbox|spade|saw|plank)/i;
  const skills = /^(attack|strength|defence|ranged|prayer|magic|runecraft|hitpoints|crafting|mining|smithing|fishing|cooking|firemaking|woodcutting|agility|herblore|thieving|fletching|slayer|farming|construction|hunter)$/i;
  return items.test(name) || skills.test(name);
}

/**
 * Parse quest rewards from the {{Quest rewards}} template in page wikitext.
 *
 * Template format:
 *   {{Quest rewards|qp=2|rewards=*{{SCP|Strength|18,650}} [[Strength]] experience ...}}
 */
export function parseRewards(wikitext: string): ParsedRewards {
  const xpRewards: { skill: string; xp: number }[] = [];
  const other: string[] = [];
  let questPoints = 0;

  if (!wikitext) return { questPoints, xpRewards, other };

  // Extract {{Quest rewards|...|qp=N|rewards=...}}
  const templateMatch = wikitext.match(
    /\{\{Quest rewards[^}]*\|qp\s*=\s*(\d+)[^}]*\|rewards\s*=([\s\S]*?)\}\}\s*$/m
  );

  if (!templateMatch) {
    // Try alternate order: rewards before qp
    const altMatch = wikitext.match(
      /\{\{Quest rewards[^}]*\|rewards\s*=([\s\S]*?)\|qp\s*=\s*(\d+)/
    );
    if (altMatch) {
      questPoints = parseInt(altMatch[2], 10);
      parseRewardLines(altMatch[1], xpRewards, other);
    } else {
      // Just try to find qp
      const qpOnly = wikitext.match(/\{\{Quest rewards[^}]*\|qp\s*=\s*(\d+)/);
      if (qpOnly) questPoints = parseInt(qpOnly[1], 10);
    }
    return { questPoints, xpRewards, other };
  }

  questPoints = parseInt(templateMatch[1], 10);
  parseRewardLines(templateMatch[2], xpRewards, other);

  return { questPoints, xpRewards, other };
}

function parseRewardLines(
  text: string,
  xpRewards: { skill: string; xp: number }[],
  other: string[],
): void {
  const lines = text.split(/\n/);

  for (const line of lines) {
    // {{SCP|Skill|Amount}} pattern — {{SCP|Strength|18,650}}
    const scpMatch = line.match(/\{\{SCP\|(\w[\w ]*)\|([\d,]+)\}\}/);
    if (scpMatch) {
      xpRewards.push({
        skill: scpMatch[1],
        xp: parseInt(scpMatch[2].replace(/,/g, ""), 10),
      });
      continue;
    }

    // Fallback: "X Skill experience" pattern
    const xpMatch = line.match(/([\d,]+)\s*\[\[(\w[\w ]*)\]\]\s*experience/i);
    if (xpMatch) {
      xpRewards.push({
        skill: xpMatch[2],
        xp: parseInt(xpMatch[1].replace(/,/g, ""), 10),
      });
      continue;
    }

    // Other rewards (non-empty, non-whitespace lines with content)
    const cleaned = line.replace(/^\*\s*/, "").replace(/\[\[([^\]|]*)\|?[^\]]*\]\]/g, "$1").trim();
    if (cleaned && !/^\s*$/.test(cleaned)) {
      other.push(cleaned);
    }
  }
}

/**
 * Strip common wikitext formatting from a string for display.
 */
export function stripWikitext(text: string): string {
  if (!text) return "";
  return text
    .replace(/<span[^>]*>([^<]*)<\/span>/g, "$1") // <span ...>text</span> → text
    .replace(/<sup[^>]*>.*?<\/sup>/g, "") // remove <sup> (e.g. [boostable])
    .replace(/<[^>]+>/g, "") // strip remaining HTML tags
    .replace(/\{\{[^}]*\|([^}]*)\}\}/g, "$1") // {{template|value}} → value
    .replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/g, "$2") // [[link|display]] → display
    .replace(/\[\[([^\]]*)\]\]/g, "$1") // [[link]] → link
    .replace(/'''([^']*)'''/g, "$1") // '''bold''' → bold
    .replace(/''([^']*)''/g, "$1") // ''italic'' → italic
    .replace(/^\*\s*/gm, "- ") // * bullet → - bullet
    .trim();
}
