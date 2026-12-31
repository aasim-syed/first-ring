import { claimEnd, getCall, playerDays, saveDebrief, type Debrief } from "./db";
import { computeStreak, streakBadges } from "./badges";
import { callBadges } from "./call-badges";
import { dailyKey } from "./daily";
import { coachNotes, scoreCall } from "./engine";
import { scenarioOfRow } from "./scenarios";
import { env } from "./env";
import { sendSms } from "./twilio";

/**
 * Scores a finished call, stores the debrief and texts it to the trainee.
 * Safe to call multiple times (WS close, Connect action, status callback):
 * only the first caller does the work. `repair` redoes a report that was never saved.
 */
export async function finalizeCall(callId: string, repair = false): Promise<Debrief | null> {
  const row = repair ? await getCall(callId) : await claimEnd(callId);
  if (!row) return (await getCall(callId))?.debrief ?? null;
  if (!row.state || row.state.turnCount === 0) return null;

  const base = scoreCall(row.state);
  const notes = await coachNotes(row.state, base.score);
  const badges: string[] = callBadges(row.state, base.score, base.timeToAddressSec);
  let streak: number | undefined;
  if (row.player_id) {
    try {
      // This call just ended, so make sure today counts even before its score row is visible.
      const today = dailyKey();
      streak = computeStreak([...(await playerDays(row.player_id)), today], today).current;
      badges.push(...streakBadges(streak));
    } catch (err) {
      console.error("streak", err); // badges are a bonus: never lose the debrief over them
    }
  }
  const debrief: Debrief = { ...base, ...notes, badges, ...(streak ? { streak } : {}) };
  await saveDebrief(callId, debrief);

  if (!repair && row.phone && !row.state.guardTriggered) {
    const s = scenarioOfRow(row);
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
