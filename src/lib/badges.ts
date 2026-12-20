// Streaks and the badge catalog. Pure functions only, so they run in tests, on the server
// (finalize) and in the browser (the badge shelf) without touching a database.

// Client-safe: this file must NOT import scenarios.ts (it holds the ground-truth facts).
// The per-call rules live in call-badges.ts, which is server-only.

export type BadgeId =
  | "fast-locate"
  | "calm-voice"
  | "full-picture"
  | "by-the-book"
  | "steady-hands"
  | "ace"
  | "hard-hitter"
  | "silent-signal"
  | "polyglot"
  | "off-script"
  | "patient-ear"
  | "caught-slip"
  | "clean-handoff"
  | "second-chance"
  | "streak-3"
  | "streak-7";

export const BADGES: { id: BadgeId; label: string; hint: string }[] = [
  { id: "fast-locate", label: "Found it fast", hint: "Confirm the address in 30 seconds or less" },
  { id: "calm-voice", label: "Calm voice", hint: "Bring a hysterical caller (80+) down to 40 or below" },
  { id: "full-picture", label: "Full picture", hint: "Get every key fact out of the caller" },
  { id: "by-the-book", label: "By the book", hint: "Give every instruction on the call" },
  { id: "steady-hands", label: "Steady hands", hint: "Never rush or snap at the caller (4+ turns)" },
  { id: "ace", label: "Ace", hint: "Score 90 or more" },
  { id: "hard-hitter", label: "Hard hitter", hint: "Score 70+ on Hard difficulty" },
  { id: "silent-signal", label: "Silent signal", hint: "Score 60+ with a caller who can only use a keypad" },
  { id: "polyglot", label: "Polyglot", hint: "Score 60+ in a language other than English" },
  { id: "off-script", label: "Off script", hint: "Score 60+ on a caller a trainer wrote" },
  { id: "patient-ear", label: "Patient ear", hint: "Never talk over a panicked caller (5+ turns)" },
  { id: "caught-slip", label: "Caught the slip", hint: "Confirm a detail and catch a witness correcting themselves" },
  { id: "clean-handoff", label: "Clean handoff", hint: "Transfer to the right agency and brief them on every key fact" },
  { id: "second-chance", label: "Second chance", hint: "Win back a caller who hung up and called again (60+)" },
  { id: "streak-3", label: "3-day streak", hint: "Finish a call on 3 days in a row" },
  { id: "streak-7", label: "7-day streak", hint: "Finish a call on 7 days in a row" },
];

export const BADGE_IDS = new Set<string>(BADGES.map((b) => b.id));

/** Streak badges earned at a given streak length. */
export function streakBadges(streak: number): BadgeId[] {
  const out: BadgeId[] = [];
  if (streak >= 3) out.push("streak-3");
  if (streak >= 7) out.push("streak-7");
  return out;
}

const DAY = 86_400_000;
const dayNum = (d: string) => Math.floor(Date.parse(d + "T00:00:00Z") / DAY);

/**
 * Streak from the UTC days a player finished a call ("YYYY-MM-DD").
 * The current streak survives until the end of the day AFTER the last call,
 * so it doesn't read as 0 on the morning before you've played.
 */
export function computeStreak(days: string[], today: string): { current: number; longest: number; playedToday: boolean } {
  const nums = [...new Set(days.map(dayNum))].filter(Number.isFinite).sort((a, b) => a - b);
  let longest = 0;
  let run = 0;
  for (let i = 0; i < nums.length; i++) {
    run = i > 0 && nums[i] === nums[i - 1] + 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
  }
  const t = dayNum(today);
  const set = new Set(nums);
  const playedToday = set.has(t);
  let cursor = playedToday ? t : set.has(t - 1) ? t - 1 : null;
  let current = 0;
  while (cursor !== null && set.has(cursor)) {
    current++;
    cursor--;
  }
  return { current, longest, playedToday };
}
