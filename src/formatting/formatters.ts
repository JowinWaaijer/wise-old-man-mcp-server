import type {
  PlayerDetailsResponse,
  PlayerResponse,
  SnapshotResponse,
  AchievementResponse,
  AchievementProgressResponse,
  SkillMetaConfig,
  BossMetaConfig,
  PlayerDeltasMapResponse,
  Skill,
  Boss,
  Activity,
} from "@wise-old-man/utils";

function num(n: number): string {
  return n.toLocaleString("en-US");
}

function pad(s: string, len: number): string {
  return s.padEnd(len);
}

function capitalize(s: string): string {
  return s
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export function formatPlayerList(players: PlayerResponse[]): string {
  if (players.length === 0) return "No players found.";

  const lines = players.map((p) => {
    const type = p.type !== "regular" ? ` (${capitalize(p.type)})` : "";
    return `- ${p.displayName}${type} | Total XP: ${num(p.exp)} | EHP: ${p.ehp.toFixed(1)} | EHB: ${p.ehb.toFixed(1)}`;
  });

  return `Found ${players.length} player(s):\n\n${lines.join("\n")}`;
}

export function formatPlayerDetails(details: PlayerDetailsResponse): string {
  const p = details;
  const lines: string[] = [];

  lines.push(`Player: ${p.displayName} (${capitalize(p.type)} ${capitalize(p.build)})`);
  lines.push(
    `Combat Level: ${details.combatLevel} | Total Level: ${getTotal(details.latestSnapshot)?.level ?? "?"} | Total XP: ${num(p.exp)}`
  );
  lines.push(
    `EHP: ${p.ehp.toFixed(1)} | EHB: ${p.ehb.toFixed(1)} | TTM: ${p.ttm.toFixed(1)} hrs | TT200M: ${p.tt200m.toFixed(1)} hrs`
  );

  if (p.updatedAt) {
    lines.push(`Last updated: ${new Date(p.updatedAt).toISOString()}`);
  }

  const snap = details.latestSnapshot;
  if (snap) {
    lines.push("");
    lines.push("=== Skills ===");
    for (const [, data] of Object.entries(snap.data.skills)) {
      const d = data as { metric: string; rank: number; level: number; experience: number };
      lines.push(
        `${pad(capitalize(d.metric), 18)} Lvl ${String(d.level).padStart(4)}    XP ${num(d.experience).padStart(13)}    Rank ${num(d.rank).padStart(10)}`
      );
    }

    const activeBosses = Object.entries(snap.data.bosses).filter(
      ([, data]) => (data as { kills: number }).kills > 0
    );
    if (activeBosses.length > 0) {
      lines.push("");
      lines.push("=== Boss Kill Counts ===");
      for (const [, data] of activeBosses) {
        const d = data as { metric: string; rank: number; kills: number; ehb: number };
        lines.push(
          `${pad(capitalize(d.metric), 30)} Kills: ${num(d.kills).padStart(8)}    Rank ${num(d.rank).padStart(10)}    EHB: ${d.ehb.toFixed(1)}`
        );
      }
    } else {
      lines.push("");
      lines.push("=== Boss Kill Counts ===");
      lines.push("(no boss kills tracked)");
    }

    const activeActivities = Object.entries(snap.data.activities).filter(
      ([, data]) => (data as { score: number }).score > 0
    );
    if (activeActivities.length > 0) {
      lines.push("");
      lines.push("=== Activities ===");
      for (const [, data] of activeActivities) {
        const d = data as { metric: string; rank: number; score: number };
        lines.push(
          `${pad(capitalize(d.metric), 30)} Score: ${num(d.score).padStart(8)}    Rank ${num(d.rank).padStart(10)}`
        );
      }
    }
  }

  return lines.join("\n");
}

function getTotal(snap: SnapshotResponse | null): { level: number; experience: number } | null {
  if (!snap) return null;
  const overall = snap.data.skills["overall" as Skill];
  if (!overall) return null;
  return { level: overall.level, experience: overall.experience };
}

export function formatPlayerGains(
  startsAt: Date | null,
  endsAt: Date | null,
  data: PlayerDeltasMapResponse
): string {
  const lines: string[] = [];

  if (startsAt && endsAt) {
    lines.push(
      `Gains from ${new Date(startsAt).toISOString().slice(0, 10)} to ${new Date(endsAt).toISOString().slice(0, 10)}`
    );
  }

  // Skills with gains
  const skillGains = Object.entries(data.skills).filter(
    ([, v]) => (v as { experience: { gained: number } }).experience.gained > 0
  );

  if (skillGains.length > 0) {
    lines.push("");
    lines.push("=== Skill Gains ===");
    for (const [, v] of skillGains) {
      const d = v as {
        metric: string;
        experience: { gained: number };
        level: { start: number; end: number; gained: number };
        ehp: { gained: number };
      };
      const levelChange =
        d.level.gained > 0 ? ` (Level ${d.level.start} → ${d.level.end})` : "";
      lines.push(
        `${pad(capitalize(d.metric), 18)} +${num(d.experience.gained)} XP${levelChange}  [+${d.ehp.gained.toFixed(1)} EHP]`
      );
    }
  }

  // Bosses with gains
  const bossGains = Object.entries(data.bosses).filter(
    ([, v]) => (v as { kills: { gained: number } }).kills.gained > 0
  );

  if (bossGains.length > 0) {
    lines.push("");
    lines.push("=== Boss Kill Gains ===");
    for (const [, v] of bossGains) {
      const d = v as {
        metric: string;
        kills: { gained: number };
        ehb: { gained: number };
      };
      lines.push(
        `${pad(capitalize(d.metric), 30)} +${num(d.kills.gained)} kills  [+${d.ehb.gained.toFixed(1)} EHB]`
      );
    }
  }

  // Activities with gains
  const activityGains = Object.entries(data.activities).filter(
    ([, v]) => (v as { score: { gained: number } }).score.gained > 0
  );

  if (activityGains.length > 0) {
    lines.push("");
    lines.push("=== Activity Gains ===");
    for (const [, v] of activityGains) {
      const d = v as { metric: string; score: { gained: number } };
      lines.push(`${pad(capitalize(d.metric), 30)} +${num(d.score.gained)} score`);
    }
  }

  if (skillGains.length === 0 && bossGains.length === 0 && activityGains.length === 0) {
    lines.push("\nNo gains recorded in this period.");
  }

  return lines.join("\n");
}

export function formatRecords(records: Array<{ playerId: number; period: string; metric: string; value: number; updatedAt: Date }>): string {
  if (records.length === 0) return "No records found.";

  const lines: string[] = [`Found ${records.length} record(s):`, ""];

  for (const r of records) {
    lines.push(
      `${pad(capitalize(r.metric), 25)} Period: ${pad(r.period, 10)} Value: ${num(r.value).padStart(12)}    (${new Date(r.updatedAt).toISOString().slice(0, 10)})`
    );
  }

  return lines.join("\n");
}

export function formatAchievements(achievements: AchievementResponse[]): string {
  if (achievements.length === 0) return "No achievements completed.";

  const lines: string[] = [`${achievements.length} achievement(s) completed:`, ""];

  for (const a of achievements) {
    const date = new Date(a.createdAt).toISOString().slice(0, 10);
    lines.push(`- ${a.name} (${capitalize(a.metric)}, threshold: ${num(a.threshold)}) — ${date}`);
  }

  return lines.join("\n");
}

export function formatAchievementProgress(progress: AchievementProgressResponse[]): string {
  if (progress.length === 0) return "No achievement progress data.";

  const incomplete = progress.filter((p) => p.absoluteProgress < 1);
  const complete = progress.filter((p) => p.absoluteProgress >= 1);

  const lines: string[] = [];

  lines.push(`Achievements: ${complete.length} completed, ${incomplete.length} in progress`);

  if (incomplete.length > 0) {
    lines.push("");
    lines.push("=== In Progress (top 20 closest) ===");
    const sorted = incomplete.sort((a, b) => b.relativeProgress - a.relativeProgress).slice(0, 20);
    for (const a of sorted) {
      const pct = (a.relativeProgress * 100).toFixed(1);
      lines.push(
        `${pad(a.name, 45)} ${pct.padStart(6)}%    Current: ${num(a.currentValue)} / ${num(a.threshold)}`
      );
    }
  }

  return lines.join("\n");
}

export function formatSnapshotTimeline(
  data: Array<{ value: number; rank: number; date: Date }>,
  metric: string
): string {
  if (data.length === 0) return `No timeline data for ${capitalize(metric)}.`;

  const lines: string[] = [
    `Timeline for ${capitalize(metric)} (${data.length} data points):`,
    "",
  ];

  for (const point of data) {
    const date = new Date(point.date).toISOString().slice(0, 10);
    lines.push(`${date}    Value: ${num(point.value).padStart(12)}    Rank: ${num(point.rank).padStart(10)}`);
  }

  return lines.join("\n");
}

export function formatEHPRates(rates: SkillMetaConfig[]): string {
  const lines: string[] = ["EHP (Efficient Hours Played) Rates:", ""];

  for (const config of rates) {
    lines.push(`=== ${capitalize(config.skill)} ===`);
    for (const method of config.methods) {
      const fromXP = num(method.startExp);
      lines.push(
        `  From ${fromXP.padStart(11)} XP: ${num(method.rate).padStart(8)} XP/hr — ${method.description}`
      );
    }
    if (config.bonuses.length > 0) {
      for (const bonus of config.bonuses) {
        lines.push(
          `  Bonus: ${capitalize(bonus.originSkill)} → ${capitalize(bonus.bonusSkill)} (ratio: ${bonus.ratio}, ${num(bonus.startExp)}–${num(bonus.endExp)} XP)`
        );
      }
    }
    lines.push("");
  }

  return lines.join("\n");
}

export function formatEHBRates(rates: BossMetaConfig[]): string {
  const lines: string[] = ["EHB (Efficient Hours Bossed) Rates:", ""];

  for (const config of rates) {
    lines.push(`${pad(capitalize(config.boss), 35)} ${num(config.rate).padStart(5)} kills/hr`);
  }

  return lines.join("\n");
}

export function formatLeaderboard(players: PlayerResponse[], metric: string): string {
  if (players.length === 0) return `No leaderboard data for ${metric}.`;

  const lines: string[] = [`${capitalize(metric)} Leaderboard:`, ""];

  players.forEach((p, i) => {
    const rank = `#${i + 1}`;
    const type = p.type !== "regular" ? ` (${capitalize(p.type)})` : "";
    lines.push(
      `${rank.padStart(4)} ${pad(p.displayName + type, 30)} EHP: ${p.ehp.toFixed(1).padStart(8)}  EHB: ${p.ehb.toFixed(1).padStart(8)}  Total XP: ${num(p.exp)}`
    );
  });

  return lines.join("\n");
}
