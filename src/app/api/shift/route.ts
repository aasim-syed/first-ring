// Starts a shift: the trainee's phone will ring with 3 emergencies in a row.
import { z } from "zod";
import { callsLast24h, createCall, createShift, shiftsToday } from "@/lib/db";
import { DIFFICULTIES, newState } from "@/lib/engine";
import { shuffledScenarioIds } from "@/lib/scenarios";
import { creditReserved, placeCall } from "@/lib/twilio";

const Body = z.object({
  phone: z.string().regex(/^\+[1-9]\d{7,14}$/, "Use international format, e.g. +14155550123"),
  difficulty: z.enum(DIFFICULTIES).optional(),
});

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid phone" }, { status: 400 });
  }
  const { phone, difficulty } = parsed.data;

  // Enough to retry, small enough that nobody can be rung over and over (override with SHIFT_LIMIT).
  const limit = Math.max(1, Number(process.env.SHIFT_LIMIT || 3));
  if ((await shiftsToday(phone)) >= limit) {
    return Response.json({ error: `Shift limit reached for today (${limit}). Come back tomorrow, dispatcher.` }, { status: 429 });
  }

  if ((await callsLast24h().catch(() => 0)) >= Math.max(1, Number(process.env.DAILY_CALL_CAP || 400))) {
    return Response.json({ error: "First Ring is very busy right now. Use the browser version, or try again later." }, { status: 429 });
  }

  if (await creditReserved()) {
    return Response.json({ error: "Outbound shifts are paused to save credit. Ring the First Ring number instead." }, { status: 429 });
  }

  const shiftId = crypto.randomUUID();
  // Calls per shift (set SHIFT_CALLS=1 while testing to save trial minutes).
  const scenarioIds = shuffledScenarioIds().slice(0, Math.max(1, Number(process.env.SHIFT_CALLS || 3)));
  await createShift(shiftId, phone, scenarioIds);

  const callId = crypto.randomUUID();
  await createCall({
    id: callId,
    scenarioId: scenarioIds[0],
    phone,
    direction: "outbound",
    shiftId,
    state: newState(scenarioIds[0], difficulty),
  });

  try {
    await placeCall(phone, callId);
  } catch (err) {
    console.error(err);
    const msg = err instanceof Error ? err.message : "Twilio error";
    return Response.json({ error: `Couldn't place the call: ${msg}` }, { status: 502 });
  }
  return Response.json({ shiftId, callId });
}
