import { WOMClient } from "@wise-old-man/utils";

export function createWOMClient(): WOMClient {
  return new WOMClient({
    apiKey: process.env.WOM_API_KEY,
    userAgent: "wise-old-man-mcp-server",
  });
}
