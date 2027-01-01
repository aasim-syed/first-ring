import twilio from "twilio";
import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "./env";

let _client: ReturnType<typeof twilio> | null = null;
export function client() {
  if (!_client) _client = twilio(env.twilioSid, env.twilioToken);
  return _client;
}

/** Parse a Twilio webhook (form-encoded) and verify its signature. */
export async function readTwilioForm(req: Request): Promise<Record<string, string> | null> {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return null; // not a form-encoded Twilio request: reject like a bad signature
  }
  const params: Record<string, string> = {};
  form.forEach((v, k) => (params[k] = String(v)));
  if (env.skipSignature) return params;

  const sig = req.headers.get("x-twilio-signature") ?? "";
  const u = new URL(req.url);
  const url = env.baseUrl + u.pathname + u.search; // public URL Twilio actually called
  return twilio.validateRequest(env.twilioToken, sig, url, params) ? params : null;
}

export function twiml(xml: string) {
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><Response>${xml}</Response>`, {
    headers: { "Content-Type": "text/xml" },
  });
}

export function xmlEscape(s: string) {
  return s.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!);
}

/** Signs a call id so the ConversationRelay socket can prove which call it belongs to. */
export function signCallId(callId: string) {
  return createHmac("sha256", env.appSecret).update(callId).digest("hex").slice(0, 32);
}
export function verifyCallId(callId: string, sig: string) {
  const a = Buffer.from(signCallId(callId));
  const b = Buffer.from(sig || "");
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function placeCall(to: string, callId: string) {
  return client().calls.create({
    to,
    from: env.twilioNumber,
    url: `${env.baseUrl}/api/voice?callId=${callId}`,
    statusCallback: `${env.baseUrl}/api/twilio/status?callId=${callId}`,
    statusCallbackEvent: ["completed"],
    // Hard cap on call length (seconds). Lower it while testing to save minutes.
    timeLimit: Number(process.env.MAX_CALL_SECONDS || 290),
  });
}

// Credit kept for people who dial the number (judges): below it, browser voice calls and outbound shifts pause.
const RESERVE_USD = Number(process.env.RESERVE_USD || 10);
let reserve: { at: number; reached: boolean } | null = null;

export async function creditReserved(): Promise<boolean> {
  if (reserve && Date.now() - reserve.at < 60_000) return reserve.reached;
  try {
    const { balance } = await client().api.v2010.accounts(env.twilioSid).balance.fetch();
    reserve = { at: Date.now(), reached: Number(balance) < RESERVE_USD };
  } catch (err) {
    console.error("balance check failed", err);
    return reserve?.reached ?? false; // a failed check must not take the app down
  }
  return reserve.reached;
}

export async function sendSms(to: string, body: string) {
  if (!env.sendSms) return;
  try {
    await client().messages.create({ to, from: env.twilioNumber, body });
  } catch (err) {
    console.error("SMS failed", err);
  }
}

export function maskPhone(p: string | null) {
  if (!p) return "unknown";
  return p.length > 4 ? `•••• ${p.slice(-4)}` : p;
}
