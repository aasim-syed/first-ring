// <Connect action> target: called when the ConversationRelay session ends.
import { after } from "next/server";
import { finalizeCall } from "@/lib/finalize";
import { readTwilioForm, twiml } from "@/lib/twilio";

export async function POST(req: Request) {
  const params = await readTwilioForm(req);
  if (!params) return new Response("Invalid signature", { status: 403 });
  const callId = new URL(req.url).searchParams.get("callId");
  if (callId) after(finalizeCall(callId).then(() => undefined));
  return twiml(
    `<Say voice="Polly.Joanna-Neural">Simulation complete. Nice work, dispatcher. Your debrief is on its way by text message.</Say><Hangup/>`,
  );
}
