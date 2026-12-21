// Weak-spot coaching and the trainer roll-up. Pure and client-safe (no scenario facts here;
// picking the next caller lives in coach-pick.ts, which is server-only).
import { computeStreak } from "./badges";

type Breakdown = { label: string; points: number; max: number }[];
export type CallSummary = {
  id: string;
  scenario_id: string;
  player: string | null;
  player_id?: string | null;
  score: number;
  created_at: string;
  breakdown: Breakdown | null;
  badges?: string[] | null;
};

/** Bonus rows don't count as weaknesses: skipping a transfer isn't a failure. */
const IGNORE = /bonus/i;

/** Average points-earned ratio per scoring row over these calls, weakest first. */
export function weakSpots(calls: Pick<CallSummary, "breakdown">[]): { label: string; pct: number }[] {
  const acc = new Map<string, { got: number; max: number }>();
  for (const c of calls) {
    for (const b of c.breakdown ?? []) {
      if (IGNORE.test(b.label) || !b.max) continue;
      const a = acc.get(b.label) ?? { got: 0, max: 0 };
      a.got += b.points;
      a.max += b.max;
      acc.set(b.label, a);
    }
  }
  return [...acc].map(([label, a]) => ({ label, pct: Math.round((100 * a.got) / a.max) })).sort((a, b) => a.pct - b.pct);
}

export type TraineeRow = {
  player: string;
  calls: number;
  avg: number;
  best: number;
  /** Oldest to newest, last 12 scores (for the sparkline). */
  scores: number[];
  /** Average of the latest 3 minus the 3 before them; null with fewer than 4 calls. */
  trend: number | null;
  weakest: { label: string; pct: number } | null;
  streak: number;
  badges: number;
  lastSeen: string;
};

/** Rolls a team's finished calls up into one row per trainee (nickname, case-insensitive). */
export function rollUp(calls: CallSummary[], today: string): TraineeRow[] {
  const by = new Map<string, CallSummary[]>();
  for (const c of calls) {
    const name = (c.player ?? "").trim();
    if (!name) continue;
    const k = name.toLowerCase();
    by.set(k, [...(by.get(k) ?? []), c]);
  }
  const rows: TraineeRow[] = [];
  for (const list of by.values()) {
    const sorted = [...list]
      .map((c) => ({ ...c, created_at: new Date(c.created_at).toISOString() }))
      .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
    const scores = sorted.map((c) => c.score);
    const avgOf = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    const trend = scores.length >= 4 ? Math.round(avgOf(scores.slice(-3)) - avgOf(scores.slice(-6, -3).length ? scores.slice(-6, -3) : scores.slice(0, -3))) : null;
    rows.push({
      player: sorted.at(-1)!.player!.trim(),
      calls: sorted.length,
      avg: Math.round(avgOf(scores)),
      best: Math.max(...scores),
      scores: scores.slice(-12),
      trend,
      weakest: weakSpots(sorted.slice(-8))[0] ?? null,
      streak: computeStreak(sorted.map((c) => c.created_at.slice(0, 10)), today).current,
      badges: new Set(sorted.flatMap((c) => c.badges ?? [])).size,
      lastSeen: sorted.at(-1)!.created_at,
    });
  }
  // Needs attention first: lowest average on top.
  return rows.sort((a, b) => a.avg - b.avg);
}

/** Team code: easy to read out loud, no look-alike characters. */
export function newTeamCode(rand: (n: number) => number = (n) => Math.floor(Math.random() * n)): string {
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 6 }, () => A[rand(A.length)]).join("");
}

export function cleanTeamCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const c = raw.trim().toUpperCase().replace(/\s+/g, "");
  return /^[A-HJ-NP-Z2-9]{6}$/.test(c) ? c : null;
}
