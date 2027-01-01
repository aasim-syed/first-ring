// Creates a call + a short-lived Twilio Voice SDK token so the trainee can take
// the call in their browser (no phone number needed, works worldwide).
import twilio from "twilio";
import { z } from "zod";
import { browserCallsLastMinute, createCall, dailyAttempts, getCall, getCustomScenario, getTeamByCode } from "@/lib/db";
import { cleanTeamCode } from "@/lib/coaching";
import { DAILY_DIFFICULTY, cleanPlayer, dailyKey, dailyScenarioId } from "@/lib/daily";
import { DIFFICULTIES, newCallbackState, newState } from "@/lib/engine";
import { env } from "@/lib/env";
import { SCENARIOS, randomScenarioId } from "@/lib/scenarios";
import { creditReserved } from "@/lib/twilio";

const Body = z.object({
  scenario: z.enum(SCENARIOS.map((s) => s.id) as [string, ...string[]]).optional(),
  difficulty: z.enum(DIFFICULTIES).optional(),
  daily: z.boolean().optional(),
  player: z.string().optional(),
  /** A trainer-made caller (scenario creator). */
  custom: z.string().regex(/^c[0-9a-f]{16}$/).optional(),
  /** Anonymous per-browser id for streaks and badges. */
  playerId: z.string().uuid().optional(),
  /** Accessible mode: the dispatcher types instead of speaking (no microphone, no Twilio call). */
  text: z.boolean().optional(),
  /** The caller who hung up is ringing back: id of the call they hung up on. */
  callbackOf: z.string().uuid().optional(),
  /** Trainer dashboard: join a team (needs a nickname in `player`). */
  team: z.string().optional(),
});

const DAILY_ATTEMPTS = 3;

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return Response.json({ error: "Unknown scenario" }, { status: 400 });

  // Protect free-tier minutes / LLM quota from a burst of visitors.
  if ((await browserCallsLastMinute()) >= 4) {
    return Response.json({ error: "The lines are busy. Try again in a minute, dispatcher." }, { status: 429 });
  }

  // Typed calls cost no Twilio credit, so they stay open.
  if (!parsed.data.text && (await creditReserved())) {
    return Response.json({ error: "Browser voice calls are paused to save credit for phone callers. Typed calls still work." }, { status: 429 });
  }

  const daily = parsed.data.daily === true;
  const key = dailyKey();
  const team = parsed.data.team ? cleanTeamCode(parsed.data.team) : null;
  if (parsed.data.team && !team) return Response.json({ error: "That team code doesn't look right." }, { status: 400 });
  const player = daily || team ? cleanPlayer(parsed.data.player) : null;
  if (team) {
    if (!player) return Response.json({ error: "Pick a nickname (2-20 letters or numbers) to join your team." }, { status: 400 });
    if (!(await getTeamByCode(team))) return Response.json({ error: "No team with that code." }, { status: 404 });
  }
  if (daily) {
    if (!player) return Response.json({ error: "Pick a nickname (2-20 letters or numbers)." }, { status: 400 });
    if ((await dailyAttempts(key, player)) >= DAILY_ATTEMPTS) {
      return Response.json({ error: `You've used your ${DAILY_ATTEMPTS} attempts today. Come back tomorrow!` }, { status: 429 });
    }
  }

  const custom = !daily && parsed.data.custom ? await getCustomScenario(parsed.data.custom) : null;
  if (!daily && parsed.data.custom && !custom) return Response.json({ error: "That caller link has expired or doesn't exist." }, { status: 404 });
  const scenarioId = custom?.id ?? (daily ? dailyScenarioId(key) : (parsed.data.scenario ?? randomScenarioId()));
  const difficulty = daily ? DAILY_DIFFICULTY : parsed.data.difficulty;
  const callId = crypto.randomUUID();

  // The caller who hung up rings back: same caller, angrier, remembers what the dispatcher already learned.
  let state = newState(scenarioId, difficulty, custom ?? undefined);
  let usedScenarioId = scenarioId;
  if (parsed.data.callbackOf) {
    const prev = await getCall(parsed.data.callbackOf);
    if (!prev?.state?.hungUp || prev.state.callbackN || prev.direction !== "browser") {
      return Response.json({ error: "Nobody is calling back." }, { status: 409 });
    }
    state = newCallbackState(prev.state);
    usedScenarioId = prev.scenario_id;
  }
  await createCall({
    id: callId, scenarioId: usedScenarioId, phone: null, direction: "browser", state,
    dailyKey: daily ? key : null, player, playerId: parsed.data.playerId ?? null, teamCode: team,
  });

  // Text-only (accessible) calls never touch Twilio: no token needed.
  if (parsed.data.text) return Response.json({ callId, text: true });

  const { AccessToken } = twilio.jwt;
  const token = new AccessToken(env.twilioSid, env.twilioApiKey, env.twilioApiSecret, {
    identity: `trainee-${callId.slice(0, 8)}`,
    ttl: 600,
  });
  token.addGrant(new AccessToken.VoiceGrant({ outgoingApplicationSid: env.twimlAppSid, incomingAllow: false }));

  return Response.json({ callId, token: token.toJwt() });
}
