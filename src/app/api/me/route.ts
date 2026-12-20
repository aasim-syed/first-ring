// Streak, stats and badges for one anonymous player id (kept in the browser, never a phone number).
import { z } from "zod";
import { playerDays, playerRecent, playerSummary } from "@/lib/db";
import { weakSpots } from "@/lib/coaching";
import { recommend } from "@/lib/coach-pick";
import { computeStreak, streakBadges } from "@/lib/badges";
import { dailyKey } from "@/lib/daily";

export async function GET(req: Request) {
  const id = z.string().uuid().safeParse(req.headers.get("x-player-id"));
  if (!id.success) return Response.json({ error: "missing player id" }, { status: 400 });
  try {
    const [days, summary, recent] = await Promise.all([playerDays(id.data), playerSummary(id.data), playerRecent(id.data)]);
    const streak = computeStreak(days, dailyKey());
    const badges = [...new Set([...summary.badges, ...streakBadges(streak.longest)])];
    // Weak-spot coaching: needs a few calls before it says anything.
    const weak = recent.length >= 2 ? weakSpots(recent)[0] : null;
    const coach = weak && weak.pct < 85 ? { weak, next: recommend(weak.label, recent.slice(0, 1).map((r) => r.scenario_id)) } : null;
    return Response.json({ streak, calls: summary.calls, best: summary.best, badges, coach }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    // DB not migrated yet: an empty shelf beats an error toast.
    return Response.json({ streak: { current: 0, longest: 0, playedToday: false }, calls: 0, best: 0, badges: [] });
  }
}
