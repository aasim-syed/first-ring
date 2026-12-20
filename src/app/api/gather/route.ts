// Trial-friendly fallback: <Gather input="speech"> + <Say> loop (no ConversationRelay).
// Slower than ConversationRelay, but works on a free Twilio trial so you can build today.
import { after } from "next/server";
import { addTurn, getCall, saveState } from "@/lib/db";
import { FALLBACK_LINE, MAX_CALL_SEC, elapsedSec, runTurn } from "@/lib/engine";
import { env } from "@/lib/env";
import { finalizeCall } from "@/lib/finalize";
import { scenarioOfRow } from "@/lib/scenarios";
import { readTwilioForm, twiml, xmlEscape } from "@/lib/twilio";

export async function POST(req: Request) {
  const params = await readTwilioForm(req);
  if (!params) return new Response("Invalid signature", { status: 403 });

  const url = new URL(req.url);
  const callId = url.searchParams.get("callId")!;
  const row = await getCall(callId);
  if (!row?.state) return twiml(`<Hangup/>`);
  const state = row.state;
  const s = scenarioOfRow(row);
  const say = (t: string) => `<Say voice="${s.caller.voice.polly}">${xmlEscape(t)}</Say>`;
  const gather =
    `<Gather input="speech" action="${xmlEscape(`${env.baseUrl}/api/gather?callId=${callId}`)}" method="POST" speechTimeout="auto" speechModel="phone_call" language="en-US"/>` +
    `<Redirect method="POST">${xmlEscape(`${env.baseUrl}/api/gather?callId=${callId}&silence=1`)}</Redirect>`;

  const speech = (params.SpeechResult ?? "").trim();
  if (!speech) {
    if (elapsedSec(state) > MAX_CALL_SEC) return end();
    return twiml(say(state.turnCount === 0 ? "Hello? Hello?! Is anyone there?" : "Hello?! Are you still there?") + gather);
  }

  let result: Awaited<ReturnType<typeof runTurn>>;
  try {
    await addTurn(callId, "dispatcher", speech, state.panic);
    result = await runTurn(state, speech);
    await Promise.all([addTurn(callId, "caller", result.reply, state.panic, result.latencyMs), saveState(callId, state)]);
  } catch (err) {
    console.error("gather turn failed", err);
    return twiml(say(FALLBACK_LINE) + gather);
  }

  if (result.end) return end(result.digits ? undefined : result.reply);
  // Keypad callers press keys instead of speaking (the caption is on the board).
  if (result.digits) return twiml(`<Play digits="${result.digits}"/>` + gather);
  return twiml(say(result.reply) + gather);

  function end(last?: string) {
    after(finalizeCall(callId).then(() => undefined));
    return twiml(
      (last ? say(last) : "") +
        `<Pause length="1"/><Say voice="Polly.Joanna-Neural">Simulation complete. Your debrief is on its way by text message.</Say><Hangup/>`,
    );
  }
}
