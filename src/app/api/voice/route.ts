// Twilio Voice webhook. Inbound calls to our number AND outbound shift calls land here.
import { createCall, getCall, attachSid, callsLast24h } from "@/lib/db";
import { newState } from "@/lib/engine";
import { env } from "@/lib/env";
import { randomScenarioId, scenarioOfRow } from "@/lib/scenarios";
import { languageTwiml } from "@/lib/languages";
import { creditReserved, readTwilioForm, signCallId, twiml, xmlEscape } from "@/lib/twilio";

// Keep this very short: nothing the trainee says is heard until the line connects after it, so a long intro
// swallows their opening "911, what's the address of your emergency?" (measured: 0/6 registered at 4 s).
const INTRO = "First Ring training call. Answer the call.";

export async function POST(req: Request) {
  const params = await readTwilioForm(req);
  if (!params) return new Response("Invalid signature", { status: 403 });

  const url = new URL(req.url);
  // Phone calls pass callId in the URL; browser (Voice SDK) calls pass it as a custom param.
  let callId = url.searchParams.get("callId") || params.callId || null;

  // A browser token stays valid for 10 minutes, so check again when it actually connects.
  if (params.From?.startsWith("client:") && (await creditReserved())) {
    return twiml(`<Say>Browser voice calls are paused. Please use a typed call.</Say><Hangup/>`);
  }

  if (callId) {
    // Outbound shift call: row was created before dialing.
    const row = await getCall(callId);
    if (!row) return twiml(`<Say>Sorry, this call has expired.</Say><Hangup/>`);
    if (params.CallSid) await attachSid(callId, params.CallSid);
  } else {
    // Spend guard: a public number can be flooded. Past the daily cap, decline politely
    // (default is far above any judging load; override with DAILY_CALL_CAP).
    const cap = Math.max(1, Number(process.env.DAILY_CALL_CAP || 400));
    if ((await callsLast24h().catch(() => 0)) >= cap) {
      return twiml(`<Say>First Ring is very busy right now. Please try the browser version, or call back later.</Say><Hangup/>`);
    }
    // Inbound call from anyone (judges!): pick a scenario.
    callId = crypto.randomUUID();
    const scenarioId = randomScenarioId();
    await createCall({
      id: callId,
      scenarioId,
      phone: params.From ?? null,
      direction: "inbound",
      callSid: params.CallSid ?? null,
      state: newState(scenarioId),
    });
  }

  const row = (await getCall(callId))!;
  const s = scenarioOfRow(row);
  const intro = `<Say voice="Polly.Joanna-Neural">${xmlEscape(s.intro ?? INTRO)}</Say>`;

  if (env.voiceMode === "gather") {
    const action = xmlEscape(`${env.baseUrl}/api/gather?callId=${callId}`);
    return twiml(
      intro +
        `<Gather input="speech" action="${action}" method="POST" speechTimeout="auto" speechModel="phone_call" language="en-US"/>` +
        `<Redirect method="POST">${xmlEscape(`${env.baseUrl}/api/gather?callId=${callId}&silence=1`)}</Redirect>`,
    );
  }

  const done = xmlEscape(`${env.baseUrl}/api/voice/done?callId=${callId}`);
  // Voice-aware panic: fork a copy of the dispatcher's audio to /api/media (loudness only, nothing is stored).
  const fork = env.voiceAware
    ? `<Start><Stream url="${xmlEscape(env.mediaUrl)}" track="inbound_track"><Parameter name="callId" value="${callId}"/><Parameter name="sig" value="${signCallId(callId)}"/></Stream></Start>`
    : "";
  return twiml(
    intro +
      fork +
      `<Connect action="${done}">` +
      `<ConversationRelay url="${xmlEscape(env.relayUrl)}" ttsProvider="${s.caller.voice.provider}" voice="${xmlEscape(s.caller.voice.voice)}" ${env.autoLanguage ? 'transcriptionLanguage="multi" ttsLanguage="en-US" transcriptionProvider="Deepgram" speechModel="nova-3-general"' : 'language="en-US"'} dtmfDetection="true"${env.talkOver ? ' includeInPrompt="turn-state" partialPrompts="true"' : ""}>` +
      (env.autoLanguage ? languageTwiml(s.caller.voice, xmlEscape) : "") +
      `<Parameter name="callId" value="${callId}"/>` +
      `<Parameter name="sig" value="${signCallId(callId)}"/>` +
      `</ConversationRelay></Connect>`,
  );
}
