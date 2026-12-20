// Media Streams WebSocket (dispatcher audio -> loudness buckets). Vercel Functions with Fluid Compute.
// Locally, `pnpm dev:relay` serves this at /media.
import { connection } from "next/server";
import { upgradeWebSocket } from "@vercel/functions";
import { handleMediaSocket } from "@/lib/media-session";

export const maxDuration = 300;

export async function GET() {
  await connection();
  return upgradeWebSocket((ws) => handleMediaSocket(ws));
}
