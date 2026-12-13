import { claimEnd, getCall, saveDebrief, type Debrief } from "./db";
import { coachNotes, scoreCall } from "./engine";
import { getScenario } from "./scenarios";
import { env } from "./env";
import { sendSms } from "./twilio";

/**
 * Scores a finished call, stores the debrief and texts it to the trainee.
 * Safe to call multiple times (WS close, Connect action, status callback):
 * only the first caller does the work.
 */
export async function finalizeCall(callId: string): Promise<Debrief | null> {
  const row = await claimEnd(callId);
  if (!row) return (await getCall(callId))?.debrief ?? null;
  if (!row.state || row.state.turnCount === 0) return null;

  const base = scoreCall(row.state);
  const notes = await coachNotes(row.state, base.score);
  const debrief: Debrief = { ...base, ...notes };
  await saveDebrief(callId, debrief);

  if (row.phone && !row.state.guardTriggered) {
    const s = getScenario(row.scenario_id);
    await sendSms(
      row.phone,
      `FIRST RING debrief: ${s.caller.name} (${s.incident})\n` +
        `Score ${debrief.score}/100, ${debrief.rank}\n` +
        (debrief.timeToAddressSec !== null ? `Location in ${debrief.timeToAddressSec}s\n` : "Location never confirmed\n") +
        `Tip: ${debrief.tip}\n${env.baseUrl}/call/${callId}`,
    );
  }
  return debrief;
}
