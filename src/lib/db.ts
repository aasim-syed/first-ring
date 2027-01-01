import { neon } from "@neondatabase/serverless";
import { env } from "./env";
import type { CallState } from "./engine";
import type { Scenario } from "./scenarios";

type Sql = (strings: TemplateStringsArray, ...values: unknown[]) => Promise<unknown>;
let _sql: Sql | null = null;

/** Neon tagged-template query. Errors are scrubbed so the password never lands in logs. */
export function sql(): Sql {
  if (!_sql) {
    const raw = neon(env.databaseUrl);
    _sql = (strings, ...values) =>
      Promise.resolve(raw(strings, ...values)).catch((e: unknown) => {
        const msg = e instanceof Error ? e.message : String(e);
        throw new Error("DB: " + msg.replace(/postgres(ql)?:\/\/[^\s"']+/gi, "postgresql://***"));
      });
  }
  return _sql;
}

export const SCHEMA = /* sql */ `
CREATE TABLE IF NOT EXISTS shifts (
  id            TEXT PRIMARY KEY,
  phone         TEXT NOT NULL,
  scenario_ids  TEXT[] NOT NULL,
  current_index INT NOT NULL DEFAULT 0,
  status        TEXT NOT NULL DEFAULT 'active',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS calls (
  id           TEXT PRIMARY KEY,
  call_sid     TEXT UNIQUE,
  shift_id     TEXT REFERENCES shifts(id),
  scenario_id  TEXT NOT NULL,
  phone        TEXT,
  direction    TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'ringing',
  state        JSONB,
  score        INT,
  debrief      JSONB,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at     TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS calls_created_idx ON calls (created_at DESC);
CREATE INDEX IF NOT EXISTS calls_shift_idx ON calls (shift_id);

ALTER TABLE calls ADD COLUMN IF NOT EXISTS is_public BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS calls_public_idx ON calls (score DESC) WHERE is_public;

ALTER TABLE calls ADD COLUMN IF NOT EXISTS daily_key TEXT;
ALTER TABLE calls ADD COLUMN IF NOT EXISTS player TEXT;
CREATE INDEX IF NOT EXISTS calls_daily_idx ON calls (daily_key, score DESC) WHERE daily_key IS NOT NULL;

-- Streaks & badges: an anonymous per-browser id (never a phone number).
ALTER TABLE calls ADD COLUMN IF NOT EXISTS player_id TEXT;
CREATE INDEX IF NOT EXISTS calls_player_idx ON calls (player_id, created_at DESC) WHERE player_id IS NOT NULL;

-- Scenario creator: trainer-written callers, reachable only by their unguessable id.
CREATE TABLE IF NOT EXISTS custom_scenarios (
  id          TEXT PRIMARY KEY,
  scenario    JSONB NOT NULL,
  prompt      TEXT NOT NULL,
  creator_id  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS custom_scenarios_created_idx ON custom_scenarios (created_at DESC);

-- Voice-aware panic: rolling loudness buckets of the dispatcher's audio (written by /api/media).
ALTER TABLE calls ADD COLUMN IF NOT EXISTS voice JSONB;

-- Trainer dashboard: a team code trainees join, and a private admin token for the supervisor.
CREATE TABLE IF NOT EXISTS teams (
  code        TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  admin_token TEXT NOT NULL UNIQUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE calls ADD COLUMN IF NOT EXISTS team_code TEXT;
CREATE INDEX IF NOT EXISTS calls_team_idx ON calls (team_code, created_at DESC) WHERE team_code IS NOT NULL;

CREATE TABLE IF NOT EXISTS turns (
  id          BIGSERIAL PRIMARY KEY,
  call_id     TEXT NOT NULL REFERENCES calls(id) ON DELETE CASCADE,
  speaker     TEXT NOT NULL,
  text        TEXT NOT NULL,
  panic       INT,
  latency_ms  INT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS turns_call_idx ON turns (call_id, id);
`;

export type CallRow = {
  id: string;
  call_sid: string | null;
  shift_id: string | null;
  scenario_id: string;
  phone: string | null;
  direction: "inbound" | "outbound" | "browser";
  status: "ringing" | "live" | "ended";
  state: CallState | null;
  score: number | null;
  debrief: Debrief | null;
  /** Anonymous browser id behind streaks and badges. */
  player_id?: string | null;
  /** Only on list queries that select `state->'custom'`. */
  custom?: Scenario | null;
  created_at: string;
  ended_at: string | null;
};

export type TurnRow = {
  id: number;
  speaker: "dispatcher" | "caller" | "system";
  text: string;
  panic: number | null;
  latency_ms: number | null;
  created_at: string;
};

export type Debrief = {
  score: number;
  rank: string;
  breakdown: { label: string; points: number; max: number; note: string }[];
  timeToAddressSec: number | null;
  finalPanic: number;
  summary: string;
  tip: string;
  /** Badge ids earned on this call (see badges.ts). */
  badges?: string[];
  /** Consecutive UTC days with a finished call, counting this one. */
  streak?: number;
};

type Rows<T> = T[];

export async function createCall(c: {
  id: string;
  scenarioId: string;
  phone: string | null;
  direction: "inbound" | "outbound" | "browser";
  shiftId?: string | null;
  callSid?: string | null;
  state: CallState;
  dailyKey?: string | null;
  player?: string | null;
  playerId?: string | null;
  teamCode?: string | null;
}) {
  await sql()`
    INSERT INTO calls (id, call_sid, shift_id, scenario_id, phone, direction, state, daily_key, player, player_id, team_code)
    VALUES (${c.id}, ${c.callSid ?? null}, ${c.shiftId ?? null}, ${c.scenarioId},
            ${c.phone}, ${c.direction}, ${JSON.stringify(c.state)}::jsonb, ${c.dailyKey ?? null}, ${c.player ?? null},
            ${c.playerId ?? null}, ${c.teamCode ?? null})`;
}

export async function getCall(id: string): Promise<CallRow | null> {
  const rows = (await sql()`SELECT * FROM calls WHERE id = ${id}`) as Rows<CallRow>;
  return rows[0] ?? null;
}

export async function getCallBySid(sid: string): Promise<CallRow | null> {
  const rows = (await sql()`SELECT * FROM calls WHERE call_sid = ${sid}`) as Rows<CallRow>;
  return rows[0] ?? null;
}

export async function attachSid(id: string, sid: string) {
  await sql()`UPDATE calls SET call_sid = ${sid} WHERE id = ${id} AND call_sid IS NULL`;
}

export async function saveState(id: string, state: CallState) {
  await sql()`
    UPDATE calls SET state = ${JSON.stringify(state)}::jsonb,
      status = CASE WHEN status = 'ringing' THEN 'live' ELSE status END
    WHERE id = ${id}`;
}

export async function addTurn(
  callId: string,
  speaker: TurnRow["speaker"],
  text: string,
  panic: number | null,
  latencyMs: number | null = null,
) {
  await sql()`
    INSERT INTO turns (call_id, speaker, text, panic, latency_ms)
    VALUES (${callId}, ${speaker}, ${text}, ${panic}, ${latencyMs})`;
}

export async function getTurns(callId: string): Promise<TurnRow[]> {
  return (await sql()`
    SELECT id, speaker, text, panic, latency_ms, created_at
    FROM turns WHERE call_id = ${callId} ORDER BY id`) as Rows<TurnRow>;
}

/** Atomically claims a call for finalisation. Returns the row only for the first caller. */
export async function claimEnd(id: string): Promise<CallRow | null> {
  const rows = (await sql()`
    UPDATE calls SET status = 'ended', ended_at = now()
    WHERE id = ${id} AND status <> 'ended'
    RETURNING *`) as Rows<CallRow>;
  return rows[0] ?? null;
}

export async function saveDebrief(id: string, debrief: Debrief) {
  await sql()`
    UPDATE calls SET debrief = ${JSON.stringify(debrief)}::jsonb, score = ${debrief.score}
    WHERE id = ${id}`;
}

export async function recentCalls(limit = 12): Promise<CallRow[]> {
  return (await sql()`
    SELECT id, scenario_id, state->'custom' AS custom, phone, direction, status, score, created_at, ended_at, shift_id
    FROM calls ORDER BY created_at DESC LIMIT ${limit}`) as Rows<CallRow>;
}

export async function createShift(id: string, phone: string, scenarioIds: string[]) {
  await sql()`INSERT INTO shifts (id, phone, scenario_ids) VALUES (${id}, ${phone}, ${scenarioIds})`;
}

export type ShiftRow = {
  id: string;
  phone: string;
  scenario_ids: string[];
  current_index: number;
  status: string;
  created_at: string;
};

export async function getShift(id: string): Promise<ShiftRow | null> {
  const rows = (await sql()`SELECT * FROM shifts WHERE id = ${id}`) as Rows<ShiftRow>;
  return rows[0] ?? null;
}

export async function advanceShift(id: string): Promise<ShiftRow | null> {
  const rows = (await sql()`
    UPDATE shifts SET current_index = current_index + 1,
      status = CASE WHEN current_index + 1 >= cardinality(scenario_ids) THEN 'done' ELSE status END
    WHERE id = ${id} RETURNING *`) as Rows<ShiftRow>;
  return rows[0] ?? null;
}

export async function shiftCalls(shiftId: string): Promise<CallRow[]> {
  return (await sql()`
    SELECT id, scenario_id, status, score, debrief, created_at, ended_at
    FROM calls WHERE shift_id = ${shiftId} ORDER BY created_at`) as Rows<CallRow>;
}

export async function shiftsToday(phone: string): Promise<number> {
  const rows = (await sql()`
    SELECT count(*)::int AS n FROM shifts
    WHERE phone = ${phone} AND created_at > now() - interval '1 day'`) as Rows<{ n: number }>;
  return rows[0]?.n ?? 0;
}

/** Phone calls started in the last 24 h (spend guard). Browser calls are left out so they can't block the number. */
export async function callsLast24h(): Promise<number> {
  const rows = (await sql()`
    SELECT count(*)::int AS n FROM calls WHERE direction <> 'browser' AND created_at > now() - interval '24 hours'`) as { n: number }[];
  return rows[0]?.n ?? 0;
}

/** Health numbers for /status: no phone numbers, no transcripts. */
export async function healthStats(): Promise<{ calls24h: number; graded24h: number; gradedAll: number; latencies: number[]; recent: boolean }> {
  const q = sql();
  const [c] = (await q`
    SELECT count(*)::int AS calls, count(score)::int AS graded
    FROM calls WHERE created_at > now() - interval '24 hours'`) as { calls: number; graded: number }[];
  const lat = (await q`
    SELECT latency_ms FROM turns
    WHERE speaker = 'caller' AND latency_ms IS NOT NULL AND created_at > now() - interval '24 hours'
    ORDER BY created_at DESC LIMIT 500`) as { latency_ms: number }[];
  // A quiet day shouldn't look like a broken app: fall back to the most recent turns ever measured.
  const recent = lat.length > 0;
  const shown = recent
    ? lat
    : ((await q`
        SELECT latency_ms FROM turns
        WHERE speaker = 'caller' AND latency_ms IS NOT NULL
        ORDER BY created_at DESC LIMIT 500`) as { latency_ms: number }[]);
  const [all] = (await q`SELECT count(score)::int AS graded FROM calls`) as { graded: number }[];
  return { calls24h: c?.calls ?? 0, graded24h: c?.graded ?? 0, gradedAll: all?.graded ?? 0, latencies: shown.map((r) => r.latency_ms), recent };
}

export async function browserCallsLastMinute(): Promise<number> {
  const rows = (await sql()`
    SELECT count(*)::int AS n FROM calls
    WHERE direction = 'browser' AND created_at > now() - interval '1 minute'`) as { n: number }[];
  return rows[0]?.n ?? 0;
}

/** Opt-in "Best calls": only finished, scored browser calls (no phone number involved) can be published. */
export async function publishCall(id: string): Promise<boolean> {
  const rows = (await sql()`
    UPDATE calls SET is_public = true
    WHERE id = ${id} AND direction = 'browser' AND status = 'ended' AND score IS NOT NULL
    RETURNING id`) as { id: string }[];
  return rows.length > 0;
}

export type PublicCall = { id: string; scenario_id: string; custom: Scenario | null; score: number; rank: string | null; difficulty: string | null; created_at: string };

export async function publicCalls(limit = 24): Promise<PublicCall[]> {
  return (await sql()`
    SELECT id, scenario_id, state->'custom' AS custom, score, debrief->>'rank' AS rank, state->>'difficulty' AS difficulty, created_at
    FROM calls WHERE is_public ORDER BY score DESC, created_at DESC LIMIT ${limit}`) as PublicCall[];
}

export type DailyEntry = { player: string; score: number; id: string };

/** Each player's best finished score for the day, highest first. */
export async function dailyLeaderboard(key: string, limit = 10): Promise<DailyEntry[]> {
  return (await sql()`
    SELECT player, score, id FROM (
      SELECT DISTINCT ON (player) player, score, id, created_at
      FROM calls
      WHERE daily_key = ${key} AND status = 'ended' AND score IS NOT NULL AND player IS NOT NULL
      ORDER BY player, score DESC, created_at ASC
    ) best ORDER BY score DESC, created_at ASC LIMIT ${limit}`) as DailyEntry[];
}

/** Attempts a player has already made today (limits farming the board). */
export async function dailyAttempts(key: string, player: string): Promise<number> {
  const rows = (await sql()`
    SELECT count(*)::int AS n FROM calls WHERE daily_key = ${key} AND lower(player) = lower(${player})`) as { n: number }[];
  return rows[0]?.n ?? 0;
}

// ---------------------------------------------------------------------------
// Scenario creator
// ---------------------------------------------------------------------------

export async function saveCustomScenario(id: string, scenario: Scenario, prompt: string, creatorId: string | null) {
  await sql()`
    INSERT INTO custom_scenarios (id, scenario, prompt, creator_id)
    VALUES (${id}, ${JSON.stringify(scenario)}::jsonb, ${prompt}, ${creatorId})`;
}

export async function getCustomScenario(id: string): Promise<Scenario | null> {
  const rows = (await sql()`SELECT scenario FROM custom_scenarios WHERE id = ${id}`) as { scenario: Scenario }[];
  return rows[0]?.scenario ?? null;
}

/** Cheap abuse guard: every generation costs LLM quota. */
export async function customScenariosLastMinute(): Promise<number> {
  const rows = (await sql()`
    SELECT count(*)::int AS n FROM custom_scenarios WHERE created_at > now() - interval '1 minute'`) as { n: number }[];
  return rows[0]?.n ?? 0;
}

// ---------------------------------------------------------------------------
// Streaks & badges
// ---------------------------------------------------------------------------

/** UTC days ("2026-12-20") on which this player finished a scored call. */
export async function playerDays(playerId: string): Promise<string[]> {
  const rows = (await sql()`
    SELECT DISTINCT to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS d
    FROM calls WHERE player_id = ${playerId} AND status = 'ended' AND score IS NOT NULL`) as { d: string }[];
  return rows.map((r) => r.d);
}

export type PlayerSummary = { calls: number; best: number; badges: string[] };

export async function playerSummary(playerId: string): Promise<PlayerSummary> {
  const rows = (await sql()`
    SELECT count(*)::int AS calls, coalesce(max(score), 0)::int AS best,
           coalesce(
             (SELECT array_agg(DISTINCT b) FROM calls c2, jsonb_array_elements_text(coalesce(c2.debrief->'badges', '[]'::jsonb)) b
              WHERE c2.player_id = ${playerId}),
             ARRAY[]::text[]) AS badges
    FROM calls WHERE player_id = ${playerId} AND status = 'ended' AND score IS NOT NULL`) as PlayerSummary[];
  return rows[0] ?? { calls: 0, best: 0, badges: [] };
}

// ---------------------------------------------------------------------------
// Voice-aware panic
// ---------------------------------------------------------------------------

export async function saveVoice(callId: string, buckets: { t: number; db: number }[]) {
  await sql()`UPDATE calls SET voice = ${JSON.stringify(buckets)}::jsonb WHERE id = ${callId}`;
}

export async function getVoice(callId: string): Promise<{ t: number; db: number }[]> {
  const rows = (await sql()`SELECT voice FROM calls WHERE id = ${callId}`) as { voice: { t: number; db: number }[] | null }[];
  return rows[0]?.voice ?? [];
}

// ---------------------------------------------------------------------------
// Weak-spot coaching & trainer dashboard
// ---------------------------------------------------------------------------

export type DebriefRow = {
  id: string;
  scenario_id: string;
  player: string | null;
  player_id: string | null;
  score: number;
  created_at: string;
  breakdown: Debrief["breakdown"] | null;
  badges: string[] | null;
};

/** A player's most recent finished calls (for weak-spot coaching). */
export async function playerRecent(playerId: string, limit = 8): Promise<DebriefRow[]> {
  return (await sql()`
    SELECT id, scenario_id, player, player_id, score, to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS created_at, debrief->'breakdown' AS breakdown, debrief->'badges' AS badges
    FROM calls WHERE player_id = ${playerId} AND status = 'ended' AND score IS NOT NULL
    ORDER BY created_at DESC LIMIT ${limit}`) as DebriefRow[];
}

export type TeamRow = { code: string; name: string; admin_token: string };

export async function createTeam(code: string, name: string, adminToken: string) {
  await sql()`INSERT INTO teams (code, name, admin_token) VALUES (${code}, ${name}, ${adminToken})`;
}

export async function getTeamByCode(code: string): Promise<TeamRow | null> {
  const rows = (await sql()`SELECT code, name, admin_token FROM teams WHERE code = ${code}`) as TeamRow[];
  return rows[0] ?? null;
}

export async function getTeamByToken(token: string): Promise<TeamRow | null> {
  const rows = (await sql()`SELECT code, name, admin_token FROM teams WHERE admin_token = ${token}`) as TeamRow[];
  return rows[0] ?? null;
}

export async function teamsLastMinute(): Promise<number> {
  const rows = (await sql()`SELECT count(*)::int AS n FROM teams WHERE created_at > now() - interval '1 minute'`) as { n: number }[];
  return rows[0]?.n ?? 0;
}

export async function teamCalls(code: string, limit = 600): Promise<DebriefRow[]> {
  return (await sql()`
    SELECT id, scenario_id, player, player_id, score, to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS created_at, debrief->'breakdown' AS breakdown, debrief->'badges' AS badges
    FROM calls WHERE team_code = ${code} AND status = 'ended' AND score IS NOT NULL
    ORDER BY created_at DESC LIMIT ${limit}`) as DebriefRow[];
}
