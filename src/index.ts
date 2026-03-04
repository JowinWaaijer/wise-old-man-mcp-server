#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createWOMClient } from "./client.js";
import { registerPlayerTools } from "./tools/player-tools.js";
import { registerEfficiencyTools } from "./tools/efficiency-tools.js";
import { registerQuestTools } from "./tools/quest-tools.js";

const server = new McpServer({
  name: "wise-old-man",
  version: "1.1.0",
});

const client = createWOMClient();

registerPlayerTools(server, client);
registerEfficiencyTools(server, client);
registerQuestTools(server);

const transport = new StdioServerTransport();
await server.connect(transport);
console.error("Wise Old Man MCP server running on stdio");
