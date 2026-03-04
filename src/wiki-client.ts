import type { WikiSyncResponse, BucketQuest } from "./types.js";

const WIKI_BASE = "https://oldschool.runescape.wiki/api.php";
const SYNC_BASE = "https://sync.runescape.wiki/runelite";
const USER_AGENT = "wise-old-man-mcp-server/1.1.0 (MCP server for OSRS; https://github.com/JowinWaaijer/wise-old-man-mcp-server)";

async function wikiGet(url: string): Promise<Response> {
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`HTTP ${res.status}: ${body || res.statusText}`);
  }
  return res;
}

/**
 * Get player data from WikiSync (quest completion, levels, diaries, etc.)
 */
export async function getPlayerSync(username: string): Promise<WikiSyncResponse> {
  const encoded = encodeURIComponent(username);
  const res = await wikiGet(`${SYNC_BASE}/player/${encoded}/STANDARD`);
  return res.json() as Promise<WikiSyncResponse>;
}

/**
 * Query the OSRS Wiki Bucket API for quest data.
 */
export async function queryQuests(
  fields: string[],
  where?: { field: string; value: string }[],
  limit = 500,
): Promise<BucketQuest[]> {
  let query = `bucket('quest').select(${fields.map((f) => `'${f}'`).join(",")})`;

  if (where) {
    for (const w of where) {
      query += `.where('${w.field}','${w.value}')`;
    }
  }

  query += `.orderBy('page_name','asc').limit(${limit}).run()`;

  const url = `${WIKI_BASE}?action=bucket&query=${encodeURIComponent(query)}&format=json&formatversion=2`;
  const res = await wikiGet(url);
  const data = await res.json() as { bucket?: BucketQuest[] };
  return data.bucket ?? [];
}

/**
 * Get the full wikitext of a quest page (for parsing rewards template).
 */
export async function getQuestPageWikitext(questName: string): Promise<string> {
  const page = questName.replace(/ /g, "_");
  const url = `${WIKI_BASE}?action=parse&page=${encodeURIComponent(page)}&prop=wikitext&format=json&formatversion=2`;
  const res = await wikiGet(url);
  const data = await res.json() as { parse?: { wikitext?: string } };
  return data.parse?.wikitext ?? "";
}

/**
 * Search quest names using opensearch.
 */
export async function searchQuestNames(query: string, limit = 10): Promise<string[]> {
  const url = `${WIKI_BASE}?action=opensearch&search=${encodeURIComponent(query)}&namespace=0&limit=${limit}&format=json`;
  const res = await wikiGet(url);
  const data = await res.json() as [string, string[]];
  return data[1] ?? [];
}
