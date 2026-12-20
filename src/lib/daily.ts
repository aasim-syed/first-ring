// Daily challenge: everyone gets the same caller (hard difficulty) each UTC day.

import { SCENARIOS } from "./scenarios";

export const DAILY_DIFFICULTY = "hard" as const;

/** "2026-12-20" in UTC, so the challenge rolls over at the same moment for everyone. */
export function dailyKey(d = new Date()): string {
  return d.toISOString().slice(0, 10);
}

/** Deterministic pick for a given day (a tiny string hash, no state needed). */
export function dailyScenarioId(key = dailyKey()): string {
  let h = 0;
  for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return SCENARIOS[h % SCENARIOS.length].id;
}

/** Nickname rules: 2-20 chars, letters/digits/space/_/-; returns the cleaned name or null. */
export function cleanPlayer(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.trim().replace(/\s+/g, " ");
  return /^[\p{L}\p{N} _-]{2,20}$/u.test(name) ? name : null;
}
