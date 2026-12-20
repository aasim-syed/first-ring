// Creates a call + a short-lived Twilio Voice SDK token so the trainee can take
// the call in their browser (no phone number needed, works worldwide).
import twilio from "twilio";
import { z } from "zod";
import { browserCallsLastMinute, createCall, dailyAttempts } from "@/lib/db";
import { DAILY_DIFFICULTY, cleanPlayer, dailyKey, dailyScenarioId } from "@/lib/daily";
import { DIFFICULTIES, newState } from "@/lib/engine";
import { env } from "@/lib/env";
import { SCENARIOS, randomScenarioId } from "@/lib/scenarios";

const Body = z.object({
  scenario: z.enum(SCENARIOS.map((s) => s.id) as [string, ...string[]]).optional(),
  difficulty: z.enum(DIFFICULTIES).optional(),
  daily: z.boolean().optional(),
  player: z.string().optional(),
});

const DAILY_ATTEMPTS = 3;

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return Response.json({ error: "Unknown scenario" }, { status: 400 });

  // Protect free-tier minutes / LLM quota from a burst of visitors.
  if ((await browserCallsLastMinute()) >= 4) {
    return Response.json({ error: "The lines are busy. Try again in a minute, dispatcher." }, { status: 429 });
  }

  const daily = parsed.data.daily === true;
  const key = dailyKey();
  const player = daily ? cleanPlayer(parsed.data.player) : null;
  if (daily) {
    if (!player) return Response.json({ error: "Pick a nickname (2-20 letters or numbers)." }, { status: 400 });
    if ((await dailyAttempts(key, player)) >= DAILY_ATTEMPTS) {
      return Response.json({ error: `You've used your ${DAILY_ATTEMPTS} attempts today. Come back tomorrow!` }, { status: 429 });
    }
  }

  const scenarioId = daily ? dailyScenarioId(key) : (parsed.data.scenario ?? randomScenarioId());
  const difficulty = daily ? DAILY_DIFFICULTY : parsed.data.difficulty;
  const callId = crypto.randomUUID();
  await createCall({
    id: callId, scenarioId, phone: null, direction: "browser", state: newState(scenarioId, difficulty),
    dailyKey: daily ? key : null, player,
  });

  const { AccessToken } = twilio.jwt;
  const token = new AccessToken(env.twilioSid, env.twilioApiKey, env.twilioApiSecret, {
    identity: `trainee-${callId.slice(0, 8)}`,
    ttl: 600,
  });
  token.addGrant(new AccessToken.VoiceGrant({ outgoingApplicationSid: env.twimlAppSid, incomingAllow: false }));

  return Response.json({ callId, token: token.toJwt() });
}
