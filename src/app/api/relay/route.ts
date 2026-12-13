// ConversationRelay WebSocket endpoint (runs on Vercel Functions with Fluid Compute).
// Locally, use `pnpm dev:relay` instead: upgradeWebSocket only works on Vercel.
import { connection } from "next/server";
import { upgradeWebSocket } from "@vercel/functions";
import { handleRelaySocket } from "@/lib/relay-session";

export const maxDuration = 300;

export async function GET() {
  await connection(); // never prerender: this route only makes sense at request time
  return upgradeWebSocket((ws) => handleRelaySocket(ws));
}
