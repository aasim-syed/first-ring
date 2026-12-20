// Streak, stats and badges for one anonymous player id (kept in the browser, never a phone number).
import { z } from "zod";
import { playerDays, playerSummary } from "@/lib/db";
import { computeStreak, streakBadges } from "@/lib/badges";
import { dailyKey } from "@/lib/daily";

export async function GET(req: Request) {
  const id = z.string().uuid().safeParse(req.headers.get("x-player-id"));
  if (!id.success) return Response.json({ error: "missing player id" }, { status: 400 });
  try {
    const [days, summary] = await Promise.all([playerDays(id.data), playerSummary(id.data)]);
    const streak = computeStreak(days, dailyKey());
    const badges = [...new Set([...summary.badges, ...streakBadges(streak.longest)])];
    return Response.json({ streak, calls: summary.calls, best: summary.best, badges }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    // DB not migrated yet: an empty shelf beats an error toast.
    return Response.json({ streak: { current: 0, longest: 0, playedToday: false }, calls: 0, best: 0, badges: [] });
  }
}
