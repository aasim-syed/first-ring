// Call status callback (completed). Finalises the call and dials the next one in a shift.
import { after } from "next/server";
import { advanceShift, createCall, getCall, getCallBySid } from "@/lib/db";
import { newCallbackState, newState } from "@/lib/engine";
import { finalizeCall } from "@/lib/finalize";
import { placeCall, readTwilioForm } from "@/lib/twilio";

export const maxDuration = 120;

export async function POST(req: Request) {
  const params = await readTwilioForm(req);
  if (!params) return new Response("Invalid signature", { status: 403 });

  const callId = new URL(req.url).searchParams.get("callId");
  const row = callId ? await getCall(callId) : params.CallSid ? await getCallBySid(params.CallSid) : null;
  if (!row) return new Response(null, { status: 204 });

  after(async () => {
    await finalizeCall(row.id);
    if (!row.shift_id || row.state?.guardTriggered) return;

    // Only advance if this call actually got answered and played.
    if (!row.state || row.state.turnCount === 0) return;
    // The caller hung up on a bad call: they ring back once (angrier) before the shift moves on.
    if (row.state.hungUp && !row.state.callbackN && row.phone) {
      await new Promise((r) => setTimeout(r, 15_000 + Math.random() * 15_000));
      const backId = crypto.randomUUID();
      await createCall({
        id: backId,
        scenarioId: row.scenario_id,
        phone: row.phone,
        direction: "outbound",
        shiftId: row.shift_id,
        state: newCallbackState(row.state),
      });
      await placeCall(row.phone, backId).catch((e) => console.error("callback failed", e));
      return;
    }
    const shift = await advanceShift(row.shift_id);
    if (!shift || shift.status === "done") return;

    // Next caller rings in 20-40 seconds, like a real shift.
    await new Promise((r) => setTimeout(r, 20_000 + Math.random() * 20_000));
    const nextId = crypto.randomUUID();
    const scenarioId = shift.scenario_ids[shift.current_index];
    await createCall({
      id: nextId,
      scenarioId,
      phone: shift.phone,
      direction: "outbound",
      shiftId: shift.id,
      state: newState(scenarioId, row.state?.difficulty), // later calls in a shift keep its difficulty
    });
    await placeCall(shift.phone, nextId).catch((e) => console.error("next call failed", e));
  });

  return new Response(null, { status: 204 });
}
