// Text-only (accessible) practice: the dispatcher types, the caller answers in text.
// Same engine, same scoring, no microphone and no phone call.
import { after } from "next/server";
import { z } from "zod";
import { addTurn, getCall, saveState } from "@/lib/db";
import { FALLBACK_LINE, runTurn } from "@/lib/engine";
import { finalizeCall } from "@/lib/finalize";

const Body = z.object({ text: z.string().trim().min(1).max(400) });
const MAX_TURNS = 60;

export const maxDuration = 60;

export async function POST(req: Request, ctx: RouteContext<"/api/calls/[id]/turn">) {
  const { id } = await ctx.params;
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return Response.json({ error: "Type something to say (up to 400 characters)." }, { status: 400 });

  const row = await getCall(id);
  // Only calls started in text mode from the browser; phone calls are never driven from here.
  if (!row?.state || row.direction !== "browser" || row.phone) return Response.json({ error: "not found" }, { status: 404 });
  if (row.status === "ended" || row.state.hungUp) {
    return Response.json({ error: "The call has ended.", end: true }, { status: 409 });
  }
  if (row.state.turnCount >= MAX_TURNS) return Response.json({ error: "That's plenty for one call." }, { status: 429 });

  const state = row.state;
  await addTurn(id, "dispatcher", parsed.data.text, state.panic);
  let result;
  try {
    result = await runTurn(state, parsed.data.text);
  } catch (err) {
    console.error("text turn failed", err);
    return Response.json({ reply: FALLBACK_LINE, end: false });
  }
  await Promise.all([addTurn(id, "caller", result.reply, state.panic, result.latencyMs), saveState(id, state)]);
  if (result.end) after(finalizeCall(id).then(() => undefined));
  return Response.json({ reply: result.reply, end: result.end, callback: !!state.hungUp && !state.callbackN });
}
