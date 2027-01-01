// Deterministic engine tests: no LLM or network needed.
// Run with: pnpm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { newState, scoreCall, speakable, applyInterrupt, leakFilter } from "../src/lib/engine";
import { rankFor } from "../src/lib/rank";
import { SCENARIOS, getScenario } from "../src/lib/scenarios";

test("every scenario has a critical address fact and unique fact ids", () => {
  for (const s of SCENARIOS) {
    assert.ok(s.facts.some((f) => f.field === "address" && f.critical), `${s.id}: no critical address`);
    const ids = s.facts.map((f) => f.id);
    assert.equal(new Set(ids).size, ids.length, `${s.id}: duplicate fact ids`);
  }
});

test("newState starts at the scenario's initial panic with nothing revealed", () => {
  for (const s of SCENARIOS) {
    const st = newState(s.id);
    assert.equal(st.panic, s.initialPanic);
    assert.deepEqual(st.revealed, []);
    assert.equal(st.guardTriggered, false);
  }
});

test("an empty call scores low, a perfect call scores high", () => {
  for (const s of SCENARIOS) {
    const empty = scoreCall(newState(s.id));
    assert.ok(empty.score < 40, `${s.id}: empty call scored ${empty.score}`);

    const st = newState(s.id);
    st.panic = 0;
    st.turnCount = 6;
    st.corrected = s.facts.filter((f) => f.wrongFirst).map((f) => f.id);
    st.revealed = s.facts.map((f) => f.id);
    for (const f of s.facts) st.firstRevealSec[f.id] = 10;
    st.given = s.instructions.map((i) => i.id);
    const perfect = scoreCall(st);
    assert.ok(perfect.score >= 90, `${s.id}: perfect call scored ${perfect.score}`);
    assert.ok(perfect.score <= 100);
  }
});

test("a calmer caller never scores lower than a panicked one", () => {
  const s = SCENARIOS[0];
  const a = newState(s.id);
  const b = newState(s.id);
  a.panic = 20;
  b.panic = 90;
  assert.ok(scoreCall(a).score > scoreCall(b).score);
});

test("rank thresholds", () => {
  assert.equal(rankFor(95), "Legend");
  assert.equal(rankFor(75), "Senior Dispatcher");
  assert.equal(rankFor(60), "Dispatcher");
  assert.equal(rankFor(40), "Probationary");
  assert.equal(rankFor(0), "Rookie");
});

test("speakable strips stage directions and markdown", () => {
  assert.equal(speakable("*sobbing* Please hurry!").trim(), "Please hurry!");
  assert.equal(speakable("It's **bad**"), "It's bad");
});

test("barge-in trims the caller's last line to what was heard", () => {
  const st = newState(getScenario(SCENARIOS[0].id).id);
  st.history.push({ role: "assistant", content: "Four twelve Maple Street, please hurry" });
  applyInterrupt(st, "Four twelve");
  assert.equal(st.history.at(-1)?.content, "Four twelve...");
});

// ---------------------------------------------------------------------------
// Turn rules (applyRules): facts unlock, panic moves, no LLM involved.
// ---------------------------------------------------------------------------
import { applyRules, isRealEmergency, runTurn, type Analysis } from "../src/lib/engine";
import { latencyStats } from "../src/lib/stats";
import { signCallId, verifyCallId } from "../src/lib/twilio";

const analysis = (over: Partial<Analysis>): Analysis => ({
  asked: [], gave: [], tone: "neutral", repeated: false, real_emergency: false, ...over,
});

test("first turn: the caller volunteers the incident without being asked", () => {
  const st = newState("frank");
  const plan = applyRules(getScenario("frank"), st, analysis({}));
  assert.ok(plan.newlyRevealed.includes("f_incident"));
});

test("a calm question unlocks the address; a rushed one leaves a panicked caller unable to answer", () => {
  const s = getScenario("frank"); // starts at panic 85, address needs <= 80
  const calm = newState("frank");
  const p1 = applyRules(s, calm, analysis({ tone: "calm", asked: ["f_address"] }));
  assert.ok(p1.newlyRevealed.includes("f_address"));
  assert.ok(calm.panic < 85);

  const rushed = newState("frank");
  const p2 = applyRules(s, rushed, analysis({ tone: "rushed", asked: ["f_address"] }));
  assert.deepEqual(p2.blocked, ["f_address"]);
  assert.ok(!rushed.revealed.includes("f_address"));
  assert.ok(rushed.panic > 85);
});

test("giving an instruction counts once and calms the caller", () => {
  const s = getScenario("frank");
  const st = newState("frank");
  applyRules(s, st, analysis({ gave: ["i_cpr"] }));
  const after = st.panic;
  assert.deepEqual(st.given, ["i_cpr"]);
  const again = applyRules(s, st, analysis({ gave: ["i_cpr"] }));
  assert.deepEqual(again.newlyGiven, []);
  assert.ok(after < s.initialPanic);
});

test("panic stays within 0..100", () => {
  const s = getScenario("frank");
  const st = newState("frank");
  for (let i = 0; i < 20; i++) applyRules(s, st, analysis({ tone: "harsh", repeated: true }));
  assert.equal(st.panic, 100);
  for (let i = 0; i < 40; i++) applyRules(s, st, analysis({ tone: "empathetic" }));
  assert.equal(st.panic, 0);
});

test("a real emergency triggers the guard and reveals nothing", () => {
  const st = newState("frank");
  const plan = applyRules(getScenario("frank"), st, analysis({ real_emergency: true, asked: ["f_address"] }));
  assert.equal(plan.guard, true);
  assert.deepEqual(st.revealed, []);
});

// ---------------------------------------------------------------------------
// Safety net
// ---------------------------------------------------------------------------
test("isRealEmergency catches real distress and ignores normal dispatching", () => {
  for (const t of [
    "wait, this is a real emergency",
    "I'm actually having a heart attack",
    "this is not a simulation",
    "I need an ambulance",
    "somebody is breaking in right now",
    "I want to kill myself",
  ]) assert.ok(isRealEmergency(t), t);
  for (const t of [
    "911, what's the address of your emergency?",
    "Is she breathing? Is her chest moving?",
    "Stay on the line, help is on the way",
    "Tell me what happened",
  ]) assert.ok(!isRealEmergency(t), t);
});

test("runTurn short-circuits a real emergency before any model call", async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = (() => { throw new Error("model must not be called"); }) as typeof fetch;
  try {
    const st = newState("frank");
    const r = await runTurn(st, "this is a real emergency");
    assert.equal(r.end, true);
    assert.equal(st.guardTriggered, true);
    assert.match(r.reply, /hang up/i);
  } finally {
    globalThis.fetch = realFetch;
  }
});

// ---------------------------------------------------------------------------
// Graceful failure: model outage must never mean dead air
// ---------------------------------------------------------------------------
test("when the model is down the caller stays in character and the call continues", async () => {
  const realFetch = globalThis.fetch;
  const { error, warn } = console;
  process.env.GROQ_API_KEY = "test";
  globalThis.fetch = (async () => new Response("down", { status: 503 })) as typeof fetch;
  console.error = console.warn = () => {};
  try {
    const st = newState("frank");
    const tokens: string[] = [];
    const r = await runTurn(st, "911, what's your emergency?", (t) => tokens.push(t));
    assert.equal(r.reply, getScenario("frank").caller.opening); // scripted, from the scenario itself
    assert.deepEqual(tokens, [r.reply]);
    assert.equal(r.end, false);
    assert.equal(st.history.at(-1)?.content, r.reply);
  } finally {
    globalThis.fetch = realFetch;
    console.error = error;
    console.warn = warn;
  }
});

// ---------------------------------------------------------------------------
// Latency stats + webhook/socket signature
// ---------------------------------------------------------------------------
test("latencyStats computes median and p95, ignoring empty values", () => {
  assert.equal(latencyStats([null, undefined, 0]), null);
  const s = latencyStats([100, 200, 300, 400, 1000, null]);
  assert.deepEqual(s, { count: 5, median: 300, p95: 1000 });
});

test("call-id signatures verify only for the right call and secret", () => {
  process.env.APP_SECRET = "unit-test-secret";
  const sig = signCallId("call-1");
  assert.ok(verifyCallId("call-1", sig));
  assert.ok(!verifyCallId("call-2", sig));
  assert.ok(!verifyCallId("call-1", ""));
  assert.ok(!verifyCallId("call-1", sig.slice(0, -1) + (sig.endsWith("0") ? "1" : "0")));
});

// ---------------------------------------------------------------------------
// Scenarios, difficulty, pickers, replay
// ---------------------------------------------------------------------------
import { DIFFICULTY } from "../src/lib/engine";
import { DIFFICULTY_PICKS, PICKS } from "../src/lib/picks";
import { buildReplay, toneMarkers } from "../src/lib/replay";
import type { CallView } from "../src/lib/call-view";

test("scenarios: unique ids, unique building slots on the 8x8 board, valid voices", () => {
  const ids = SCENARIOS.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length);
  const b = SCENARIOS.map((s) => s.building);
  assert.equal(new Set(b).size, b.length, "two scenarios share a building");
  for (const s of SCENARIOS) {
    assert.ok(s.building >= 0 && s.building <= 63, `${s.id}: building ${s.building}`);
    assert.ok(["ElevenLabs", "Google", "Amazon"].includes(s.caller.voice.provider));
    assert.ok(s.instructions.length >= 3 && s.events.length >= 1 && s.closing.length > 0, s.id);
  }
});

test("the client-safe picker list matches the scenarios exactly", () => {
  assert.deepEqual(PICKS.map((p) => p.id).sort(), SCENARIOS.map((s) => s.id).sort());
  assert.deepEqual(DIFFICULTY_PICKS.map((d) => d.id), ["easy", "normal", "hard"]);
});

test("difficulty: easy starts calmer, hard starts more panicked, normal is unchanged", () => {
  const base = getScenario("frank").initialPanic;
  assert.equal(newState("frank").panic, base);
  assert.equal(newState("frank", "easy").panic, base + DIFFICULTY.easy.startPanic);
  assert.equal(newState("frank", "hard").panic, Math.min(100, base + DIFFICULTY.hard.startPanic));
  assert.equal(newState("frank", "hard").panicSeries[0].panic, newState("frank", "hard").panic);
});

test("difficulty: the same calm turn helps more on easy than on hard", () => {
  const s = getScenario("jess");
  const after = (d: "easy" | "normal" | "hard") => {
    const st = newState("jess", d);
    st.panic = 60; // same starting point, so only the rules differ
    applyRules(s, st, analysis({ tone: "calm" }));
    return st.panic;
  };
  assert.ok(after("easy") < after("normal"));
  assert.ok(after("normal") < after("hard"));
});

test("difficulty: a rushed turn hurts more on hard, and hard drifts upward every turn", () => {
  const s = getScenario("jess");
  const rushed = (d: "easy" | "normal" | "hard") => {
    const st = newState("jess", d);
    st.panic = 50;
    applyRules(s, st, analysis({ tone: "rushed" }));
    return st.panic;
  };
  assert.ok(rushed("easy") < rushed("normal"));
  assert.ok(rushed("normal") < rushed("hard"));
  const st = newState("jess", "hard");
  st.panic = 50;
  applyRules(s, st, analysis({ tone: "neutral" }));
  assert.ok(st.panic > 50 - 2, "neutral on hard should not calm the caller");
});

test("difficulty: hard makes a panicked caller block information sooner", () => {
  const s = getScenario("jess"); // j_address needs panic <= 85
  const ask = (d: "easy" | "normal" | "hard") => {
    const st = newState("jess", d);
    st.panic = 88;
    return applyRules(s, st, analysis({ tone: "neutral", asked: ["j_address"] })).blocked.length;
  };
  assert.equal(ask("easy"), 0);
  assert.equal(ask("hard"), 1);
});

test("old saved calls without a difficulty behave as normal", () => {
  const st = newState("frank");
  delete st.difficulty;
  const before = st.panic;
  applyRules(getScenario("frank"), st, analysis({ tone: "calm" }));
  assert.ok(st.panic < before);
});

const view = (over: Partial<CallView>): Pick<CallView, "turns" | "panicSeries" | "tones"> => ({
  turns: [], panicSeries: [{ t: 0, panic: 80 }], tones: [], ...over,
});

test("replay groups transcript into exchanges aligned with panic and tone", () => {
  const v = view({
    turns: [
      { id: 1, speaker: "dispatcher", text: "911?", panic: 80, latency: null },
      { id: 2, speaker: "caller", text: "help!", panic: 82, latency: 500 },
      { id: 3, speaker: "dispatcher", text: "address and name and what happened", panic: 82, latency: null },
      { id: 4, speaker: "caller", text: "I can't...", panic: 90, latency: 600 },
    ],
    panicSeries: [{ t: 0, panic: 80 }, { t: 4, panic: 82 }, { t: 12, panic: 90 }],
    tones: ["calm", "rushed"],
  });
  const ex = buildReplay(v);
  assert.equal(ex.length, 2);
  assert.deepEqual([ex[0].dispatcher, ex[0].caller, ex[0].t, ex[0].tone], ["911?", "help!", 4, "calm"]);
  assert.deepEqual([ex[1].t, ex[1].panic, ex[1].tone], [12, 90, "rushed"]);
  assert.deepEqual(toneMarkers(v), [{ t: 12, panic: 90, tone: "rushed", index: 1 }]);
});

test("replay copes with empty or caller-first transcripts", () => {
  assert.deepEqual(buildReplay(view({})), []);
  const ex = buildReplay(view({ turns: [{ id: 1, speaker: "caller", text: "hello?", panic: 70, latency: null }] }));
  assert.equal(ex.length, 1);
  assert.equal(ex[0].dispatcher, null);
  assert.deepEqual(toneMarkers(view({})), []);
});

test("language tags map to supported languages and switch messages carry full settings", async () => {
  const { langFromTag, switchMessage, LANGUAGES } = await import("../src/lib/languages");
  assert.equal(langFromTag("es-MX"), "es");
  assert.equal(langFromTag("hi"), "hi");
  assert.equal(langFromTag("ja-JP"), null);
  assert.equal(langFromTag(undefined), null);
  const m = switchMessage("fr") as Record<string, string>;
  assert.equal(m.type, "language");
  assert.equal(m.ttsLanguage, "fr-FR");
  assert.ok(m.voice && m.transcriptionProvider && m.speechModel);
  for (const l of Object.values(LANGUAGES)) assert.ok(l.guard && l.fallback);
});

test("a real emergency in Spanish is answered with the Spanish guard line", async () => {
  const { runTurn } = await import("../src/lib/engine");
  const { LANGUAGES } = await import("../src/lib/languages");
  const st = newState(SCENARIOS[0].id);
  const r = await runTurn(st, "this is a real emergency, I need an ambulance", undefined, "es");
  assert.equal(r.reply, LANGUAGES.es.guard);
  assert.equal(st.lang, "es");
});

test("silence escalates panic, then the caller hangs up on the 4th nudge", async () => {
  const { silenceNudge } = await import("../src/lib/engine");
  const { LANGUAGES } = await import("../src/lib/languages");
  const st = newState(SCENARIOS[0].id);
  st.turnCount = 1;
  const start = st.panic;
  const a = silenceNudge(st);
  assert.equal(a.line, LANGUAGES.en.silence[0]);
  assert.ok(!a.hangup && st.panic >= start);
  silenceNudge(st);
  silenceNudge(st);
  const last = silenceNudge(st);
  assert.ok(last.hangup && st.silenceHangup && st.wrapUp);
  assert.equal(last.line, LANGUAGES.en.hangup);
  assert.ok(st.panic <= 100);
});

test("a panicked caller cuts in on a long dispatcher turn, with a cooldown", async () => {
  const { cutInLine } = await import("../src/lib/engine");
  const st = newState(SCENARIOS[0].id);
  st.panic = 80;
  const long = "okay sir I need you to tell me the address and what happened and who is hurt and are you safe right now";
  assert.ok(cutInLine(st, long, 100000, 0));
  assert.equal(cutInLine(st, long, 105000, 100000), null); // cooldown
  assert.equal(cutInLine(st, "address?", 200000, 0), null); // too short
  st.panic = 30;
  assert.equal(cutInLine(st, long, 300000, 0), null); // calm caller doesn't interrupt
});

test("every scenario event with a sound effect points at a real clip", async () => {
  const fs = await import("node:fs");
  const src = fs.readFileSync("src/lib/sfx.ts", "utf8");
  const clips = [...src.matchAll(/"(siren|alarm|crackle|wind|murmur|sizzle)"/g)].map((m) => m[1]);
  assert.ok(clips.length > 0);
  for (const c of new Set(clips)) assert.ok(fs.existsSync(`public/sfx/${c}.mp3`), c);
});

test("daily challenge is deterministic per day and nicknames are validated", async () => {
  const { dailyKey, dailyScenarioId, cleanPlayer } = await import("../src/lib/daily");
  assert.equal(dailyKey(new Date("2026-12-20T23:59:59Z")), "2026-12-20");
  assert.equal(dailyScenarioId("2026-12-20"), dailyScenarioId("2026-12-20"));
  const seen = new Set(Array.from({ length: 30 }, (_, i) => dailyScenarioId(`2027-01-${String(i + 1).padStart(2, "0")}`)));
  assert.ok(seen.size > 1, "scenarios should vary across days");
  assert.equal(cleanPlayer("  Night  Owl "), "Night Owl");
  assert.equal(cleanPlayer("x"), null);
  assert.equal(cleanPlayer("<script>"), null);
  assert.equal(cleanPlayer(42), null);
});

// ---------------------------------------------------------------------------
// Keypad (DTMF) callers
// ---------------------------------------------------------------------------
import { keypadReply, limitToOneAnswer, silenceNudge } from "../src/lib/engine";
import { POOL, randomScenarioId, scenarioOf, shuffledScenarioIds } from "../src/lib/scenarios";

test("opt-in scenarios never come up unannounced (inbound calls, shifts, daily)", async () => {
  const { dailyScenarioId } = await import("../src/lib/daily");
  assert.ok(SCENARIOS.some((s) => s.optIn), "expected at least one opt-in scenario");
  assert.ok(POOL.every((s) => !s.optIn));
  for (let i = 0; i < 100; i++) assert.ok(!getScenario(randomScenarioId()).optIn);
  assert.ok(shuffledScenarioIds().every((id) => !getScenario(id).optIn));
  for (let d = 1; d <= 60; d++) assert.ok(!getScenario(dailyScenarioId(`2027-02-${String(d).padStart(2, "0")}`)).optIn);
});

test("keypad caller: yes/no keys, house number digits, and a caption for the board", async () => {
  const s = getScenario("noor");
  assert.equal(s.mode, "dtmf");
  const st = newState("noor");
  const first = applyRules(s, st, analysis({}));
  assert.deepEqual(keypadReply(s, st, first).digits, "1"); // volunteers "emergency? yes"

  const addr = applyRules(s, st, analysis({ tone: "calm", asked: ["n_address"] }));
  const a = keypadReply(s, st, addr);
  assert.equal(a.digits, "2417");
  assert.match(a.caption, /^Keypad 2 4 1 7:/);
  const { keypadSpeech } = await import("../src/lib/engine");
  assert.equal(keypadSpeech("2417"), "two, four, one, seven.");
  assert.equal(keypadSpeech("1"), "Yes.");
  assert.equal(keypadSpeech("2"), "No.");
  assert.equal(keypadSpeech("13"), "Yes. I can't answer that.");

  const no = applyRules(s, st, analysis({ tone: "calm", asked: ["n_breath"] }));
  assert.equal(keypadReply(s, st, no).digits, "2"); // "can you breathe?" -> no
});

test("keypad caller answers one thing at a time; extra answers are held back and not scored", () => {
  const s = getScenario("noor");
  const st = newState("noor");
  applyRules(s, st, analysis({})); // first turn
  const plan = applyRules(s, st, analysis({ tone: "calm", asked: ["n_allergy", "n_epi", "n_door"] }));
  assert.equal(plan.newlyRevealed.length, 3);
  const held = limitToOneAnswer(st, plan);
  assert.deepEqual(plan.newlyRevealed, ["n_allergy"]);
  assert.deepEqual(held, ["n_epi", "n_door"]);
  assert.ok(st.revealed.includes("n_allergy") && !st.revealed.includes("n_epi") && !st.revealed.includes("n_door"));
  assert.equal(st.firstRevealSec["n_epi"], undefined);
  const r = keypadReply(s, st, plan, held);
  assert.equal(r.digits, "13"); // yes, then "one question at a time"
  // asking again later works
  const again = applyRules(s, st, analysis({ tone: "calm", asked: ["n_epi"] }));
  assert.deepEqual(again.newlyRevealed, ["n_epi"]);
});

test("keypad caller presses 3 when the question can't be answered, or when panic blocks it", () => {
  const s = getScenario("noor");
  const st = newState("noor");
  applyRules(s, st, analysis({}));
  const none = applyRules(s, st, analysis({ tone: "neutral" }));
  assert.equal(keypadReply(s, st, none).digits, "3");

  const hot = newState("noor");
  hot.panic = 100;
  applyRules(s, hot, analysis({}));
  const blocked = applyRules(s, hot, analysis({ tone: "harsh", asked: ["n_address"] }));
  assert.deepEqual(blocked.blocked, ["n_address"]);
  assert.equal(keypadReply(s, hot, blocked).digits, "3");
});

test("keypad caller: instructions are 'yes' taps, silence taps 333 and the line drops on the 4th", () => {
  const s = getScenario("noor");
  const st = newState("noor");
  applyRules(s, st, analysis({}));
  const plan = applyRules(s, st, analysis({ tone: "calm", gave: ["i_epi"] }));
  assert.equal(keypadReply(s, st, plan).digits, "1");

  const quiet = newState("noor");
  quiet.turnCount = 1;
  assert.equal(silenceNudge(quiet).digits, "333");
  silenceNudge(quiet);
  silenceNudge(quiet);
  const last = silenceNudge(quiet);
  assert.ok(last.hangup && !last.digits && quiet.silenceHangup);
});

test("a perfect keypad call scores like any other call", () => {
  const s = getScenario("noor");
  const st = newState("noor");
  st.panic = 10;
  st.turnCount = 6;
  st.revealed = s.facts.map((f) => f.id);
  for (const f of s.facts) st.firstRevealSec[f.id] = 15;
  st.given = s.instructions.map((i) => i.id);
  assert.ok(scoreCall(st).score >= 90);
});

// ---------------------------------------------------------------------------
// Streaks & badges
// ---------------------------------------------------------------------------
import { BADGE_IDS, BADGES, computeStreak, streakBadges } from "../src/lib/badges";
import { callBadges } from "../src/lib/call-badges";

test("streak: counts consecutive UTC days, survives until the end of tomorrow, resets after a gap", () => {
  assert.deepEqual(computeStreak([], "2027-01-10"), { current: 0, longest: 0, playedToday: false });
  assert.deepEqual(computeStreak(["2027-01-10"], "2027-01-10"), { current: 1, longest: 1, playedToday: true });
  const run = ["2027-01-08", "2027-01-09", "2027-01-10"];
  assert.equal(computeStreak(run, "2027-01-10").current, 3);
  // Hasn't played yet today: the streak is still alive
  assert.deepEqual(computeStreak(run, "2027-01-11"), { current: 3, longest: 3, playedToday: false });
  // Missed a whole day: current resets but the longest run is remembered
  assert.deepEqual(computeStreak(run, "2027-01-12"), { current: 0, longest: 3, playedToday: false });
  // Duplicates, disorder, and month/year rollovers
  assert.equal(computeStreak(["2027-01-01", "2026-12-31", "2026-12-30", "2026-12-31"], "2027-01-01").current, 3);
  assert.equal(computeStreak(["2027-01-03", "2027-01-01", "2027-01-02", "2026-12-20"], "2027-01-03").longest, 3);
  assert.deepEqual(streakBadges(2), []);
  assert.deepEqual(streakBadges(3), ["streak-3"]);
  assert.deepEqual(streakBadges(9), ["streak-3", "streak-7"]);
});

test("badge catalog has unique ids and every per-call badge id is in it", () => {
  assert.equal(new Set(BADGES.map((b) => b.id)).size, BADGES.length);
  const s = getScenario("frank");
  const st = newState("frank", "hard");
  st.panicSeries = [{ t: 0, panic: 95 }, { t: 40, panic: 30 }];
  st.panic = 30;
  st.turnCount = 6;
  st.toneLog = ["calm", "empathetic", "calm", "calm", "calm", "calm"];
  st.revealed = s.facts.map((f) => f.id);
  st.given = s.instructions.map((i) => i.id);
  st.lang = "es";
  const got = callBadges(st, 92, 22);
  for (const id of ["fast-locate", "calm-voice", "full-picture", "by-the-book", "steady-hands", "ace", "hard-hitter", "polyglot"]) {
    assert.ok(got.includes(id as never), `missing ${id}`);
  }
  assert.ok(got.every((b) => BADGE_IDS.has(b)));
  assert.ok(!got.includes("silent-signal" as never) && !got.includes("off-script" as never));
});

test("badges are not handed out for weak or rushed calls", () => {
  const st = newState("frank");
  st.turnCount = 5;
  st.toneLog = ["rushed", "calm", "calm", "calm", "calm"];
  st.panic = 80;
  const got = callBadges(st, 35, null);
  assert.deepEqual(got, []);
});

test("keypad and trainer-made calls earn their own badges", () => {
  const st = newState("noor");
  assert.ok(callBadges(st, 65, 40).includes("silent-signal"));
  assert.ok(!callBadges(st, 50, 40).includes("silent-signal"));
});

// ---------------------------------------------------------------------------
// Scenario creator
// ---------------------------------------------------------------------------
import { CreatorError, buildScenario, buildingFor } from "../src/lib/creator";

const draft = () => ({
  title: "Gas Station",
  incident: "Vehicle into fuel pumps",
  caller: { name: "Omar Nasser", age: 41, persona: "Omar, 41, shaking, smells fuel, the clerk ran off.", opening: "A car just hit the pumps!", voice: "man" },
  initialPanic: 72,
  facts: [
    { label: "Incident", field: "incident", value: "a car drove into the fuel pumps", askCue: "what happened", volunteered: true, critical: true },
    { label: "Address", field: "address", value: "the Shell on Pine and Third", askCue: "where are you", maxPanic: 80, critical: true },
    { label: "Fuel", field: "hazard", value: "fuel is pouring on the ground", askCue: "hazards", critical: true },
    { label: "Driver", field: "patient", value: "the driver isn't moving", askCue: "injuries", critical: true },
    { label: "Clerk", field: "detail", value: "the clerk ran off", askCue: "anyone else" },
  ],
  instructions: [
    { label: "Back away", cue: "tell him to move back", reaction: "Omar backs off." },
    { label: "No flames", cue: "tell him to put out any cigarettes", reaction: "Omar drops his cigarette and stamps it out." },
  ],
  events: [{ atSec: 500, inject: "A spark flies from the car.", panicDelta: 90 }],
  closing: "Fire trucks are here!",
});

test("creator: a good draft becomes a valid, scoreable scenario with safe ids and clamped numbers", () => {
  const s = buildScenario(draft(), "c0123456789abcdef");
  assert.equal(s.id, "c0123456789abcdef");
  assert.deepEqual(s.facts.map((f) => f.id), ["c1", "c2", "c3", "c4", "c5"]);
  assert.equal(s.caller.voice.provider, "ElevenLabs");
  assert.equal(s.events[0].atSec, 170); // clamped
  assert.equal(s.events[0].panicDelta, 20); // clamped
  assert.ok(s.building >= 0 && s.building <= 63 && s.building === buildingFor(s.id));
  // The engine can play it: state carries the scenario, and scoring works without a built-in id.
  const st = newState(s.id, "normal", s);
  assert.equal(scenarioOf(st), s);
  assert.equal(applyRules(s, st, analysis({})).newlyRevealed[0], "c1");
  assert.ok(scoreCall(st).score >= 0);
  st.revealed = s.facts.map((f) => f.id);
  st.given = s.instructions.map((i) => i.id);
  st.panic = 5;
  for (const f of s.facts) st.firstRevealSec[f.id] = 12;
  assert.ok(scoreCall(st).score >= 90);
});

test("creator: repairs a missing 'critical address' / 'says first' flag, rejects drafts it can't repair", () => {
  const d = draft();
  d.facts[1].critical = false;
  d.facts[0].volunteered = false;
  const s = buildScenario(d, "c0123456789abcdef");
  assert.ok(s.facts.find((f) => f.field === "address")?.critical);
  assert.ok(s.facts.some((f) => f.volunteered));

  const noAddr = draft();
  noAddr.facts = noAddr.facts.filter((f) => f.field !== "address").concat([{ label: "Extra", field: "detail", value: "x", askCue: "y" } as never]);
  assert.throws(() => buildScenario(noAddr, "c1"), CreatorError);
  assert.throws(() => buildScenario({ title: "x" }, "c1"), CreatorError);
});

test("creator: drafts with phone numbers, emails or links are rejected", () => {
  for (const bad of ["call me on 415-555-0123", "email omar@example.com", "see https://evil.example"]) {
    const d = draft();
    d.caller.persona = bad;
    assert.throws(() => buildScenario(d, "c1"), /phone numbers, emails or links/);
  }
});

test("creator: unknown voices fall back, volunteered facts are never panic-gated, an address is never volunteered", () => {
  const d = draft() as ReturnType<typeof draft> & Record<string, unknown>;
  (d.caller as { voice: string }).voice = "robot";
  (d.facts[0] as { maxPanic?: number }).maxPanic = 60;
  (d.facts[1] as { volunteered?: boolean }).volunteered = true;
  const s = buildScenario(d, "c1");
  assert.equal(s.caller.voice.provider, "Google"); // "woman" default
  assert.equal(s.facts[0].maxPanic, undefined);
  assert.ok(!s.facts[1].volunteered);
});

test("trainer-made calls round-trip through the DB row shape and the public view hides the answers", async () => {
  const { scenarioOfRow, publicScenario } = await import("../src/lib/scenarios");
  const s = buildScenario(draft(), "c0123456789abcdef");
  const st = newState(s.id, "normal", s);
  const viaState = scenarioOfRow({ scenario_id: s.id, state: JSON.parse(JSON.stringify(st)) });
  assert.equal(viaState.facts[1].value, "the Shell on Pine and Third");
  const viaList = scenarioOfRow({ scenario_id: s.id, custom: s });
  assert.equal(viaList.title, "Gas Station");
  assert.throws(() => scenarioOfRow({ scenario_id: "c-missing" }));
  assert.ok(!JSON.stringify(publicScenario(s)).includes("Shell"));
});

// ---------------------------------------------------------------------------
// Client bundle hygiene: scenarios.ts holds every caller's answers
// ---------------------------------------------------------------------------
test("the demo snapshot matches Frank's real scenario", async () => {
  const { FRANK_PUBLIC, FRANK_VALUES } = await import("../src/lib/demo");
  const { publicScenario } = await import("../src/lib/scenarios");
  const frank = getScenario("frank");
  assert.deepEqual(FRANK_PUBLIC, publicScenario(frank));
  for (const [id, value] of Object.entries(FRANK_VALUES)) {
    assert.equal(frank.facts.find((f) => f.id === id)?.value, value, id);
  }
});

test("browser-side code never imports scenarios.ts as a value (that would ship every answer to the browser)", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const files: string[] = [];
  const walk = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(ts|tsx)$/.test(e.name)) files.push(p);
    }
  };
  walk("src");
  // Anything a "use client" file pulls in, plus the shared client-safe libs.
  const clientSafe = new Set(["src/lib/demo.ts", "src/lib/badges.ts", "src/lib/picks.ts", "src/lib/player-client.ts", "src/lib/call-view.ts", "src/lib/stats.ts", "src/lib/replay.ts", "src/lib/rank.ts"].map((f) => path.normalize(f)));
  for (const f of files) {
    const src = fs.readFileSync(f, "utf8");
    if (!src.trimStart().startsWith('"use client"') && !clientSafe.has(path.normalize(f))) continue;
    const bad = [...src.matchAll(/^import\s+(?!type\b)[^;]*?from\s+["'](?:@\/lib\/|\.\/|\.\.\/lib\/)(scenarios|engine|creator|call-badges|db)["']/gm)];
    assert.equal(bad.length, 0, `${f} imports a server-only module: ${bad[0]?.[0]}`);
  }
});

// ---------------------------------------------------------------------------
// Talk-over scoring, unreliable witness, transfer + handoff, hang-up + call-back
// ---------------------------------------------------------------------------
import { newCallbackState, transferTurn, shownValue } from "../src/lib/engine";

test("talking over a panicked caller mid-sentence is counted and costs listening points", () => {
  const st = newState("frank");
  st.turnCount = 3;
  st.history.push({ role: "assistant", content: "Four twelve Alder Street apartment three B please hurry" });
  assert.equal(applyInterrupt(st, "Four twelve Alder"), true);
  assert.equal(st.talkOvers, 1);
  assert.equal(scoreCall(st).breakdown.find((b) => b.label === "Listening")?.points, 2);

  // a nearly-finished line, a short line, or a calm caller doesn't count
  st.history.push({ role: "assistant", content: "Four twelve Alder Street apartment three B please hurry" });
  assert.equal(applyInterrupt(st, "Four twelve Alder Street apartment three B please"), false);
  st.history.push({ role: "assistant", content: "Okay okay" });
  assert.equal(applyInterrupt(st, "Okay"), false);
  st.panic = 30;
  st.history.push({ role: "assistant", content: "Four twelve Alder Street apartment three B please hurry" });
  assert.equal(applyInterrupt(st, "Four"), false);
  assert.equal(st.talkOvers, 1);

  const fresh = newState("frank"); // never started: no free listening points
  assert.equal(scoreCall(fresh).breakdown.find((b) => b.label === "Listening")?.points, 0);
});

test("score breakdown never exceeds 100 and rows add up (handoff is a capped bonus)", () => {
  const s = getScenario("frank");
  const st = newState("frank");
  st.panic = 0;
  st.turnCount = 8;
  st.revealed = s.facts.map((f) => f.id);
  for (const f of s.facts) st.firstRevealSec[f.id] = 10;
  st.given = s.instructions.map((i) => i.id);
  const noTransfer = scoreCall(st);
  assert.equal(noTransfer.score, 100);
  st.transfer = { to: "ems", stage: "done", covered: s.facts.filter((f) => f.critical).map((f) => f.id), asks: 1 };
  const withTransfer = scoreCall(st);
  assert.equal(withTransfer.score, 100); // capped
  assert.equal(withTransfer.breakdown.find((b) => b.label.startsWith("Handoff"))?.points, 10);
  st.panic = 40;
  assert.ok(scoreCall(st).score > scoreCall({ ...st, transfer: undefined }).score - 1); // the bonus can only help
});

test("unreliable witness: wrong detail first, corrected only when the dispatcher confirms; counts only after", () => {
  const s = getScenario("tariq");
  const addr = s.facts.find((f) => f.id === "t_address")!;
  const st = newState("tariq");
  applyRules(s, st, analysis({})); // first turn
  const p1 = applyRules(s, st, analysis({ tone: "calm", asked: ["t_address"] }));
  assert.deepEqual(p1.wrong, ["t_address"]);
  assert.equal(shownValue(addr, st), addr.wrongFirst);
  const before = scoreCall(st).breakdown.find((b) => b.label === "Location");
  assert.equal(before?.points, 0, "a wrong address must not score");

  const p2 = applyRules(s, st, analysis({ tone: "calm", asked: ["t_address"], repeated: true }));
  assert.deepEqual(p2.corrections, ["t_address"]);
  assert.equal(shownValue(addr, st), addr.value);
  assert.ok((scoreCall(st).breakdown.find((b) => b.label === "Location")?.points ?? 0) > 20);
  // asking a third time doesn't "correct" again
  assert.deepEqual(applyRules(s, st, analysis({ asked: ["t_address"] })).corrections, []);
});

test("confirming an unreliable witness is not punished as a repeated question", () => {
  const s = getScenario("tariq");
  const a = newState("tariq");
  const b = newState("tariq");
  applyRules(s, a, analysis({}));
  applyRules(s, b, analysis({}));
  applyRules(s, a, analysis({ tone: "calm", asked: ["t_address"] }));
  applyRules(s, b, analysis({ tone: "calm", asked: ["t_address"] }));
  const pa = a.panic, pb = b.panic;
  applyRules(s, a, analysis({ tone: "calm", asked: ["t_address"], repeated: true })); // confirming the witness
  applyRules(s, b, analysis({ tone: "calm", asked: ["t_onset"], repeated: true })); // genuinely repeating something else
  assert.ok(a.panic - pa < b.panic - pb, "the confirm should not add the +5 repeat penalty");
});

test("transfer: wrong agency is refused, right agency asks for a summary, handoff covers facts then hands back", () => {
  const s = getScenario("frank");
  const st = newState("frank");
  const tr = () => st.transfer; // (a getter keeps TypeScript from narrowing it to undefined)
  st.turnCount = 3;
  st.revealed = s.facts.filter((f) => f.critical).map((f) => f.id);
  assert.match(transferTurn(s, st, analysis({ transfer: "fire" }))!, /not ours/);
  assert.equal(st.wrongTransfers, 1);
  assert.equal(st.transfer, undefined);
  assert.equal(transferTurn(s, st, analysis({})), null); // an ordinary caller turn

  assert.match(transferTurn(s, st, analysis({ transfer: "ems" }))!, /Go ahead with your summary/);
  assert.equal(tr()?.stage, "await");
  const first = transferTurn(s, st, analysis({ handoff: ["f_address"] }))!;
  assert.match(first, /I still need/);
  assert.deepEqual(tr()?.covered, ["f_address"]);
  const second = transferTurn(s, st, analysis({ handoff: ["f_conscious"] }))!; // second briefing turn: they roll with what they have
  assert.match(second, /rolling with what we have/);
  assert.equal(tr()?.stage, "done");
  assert.equal(transferTurn(s, st, analysis({ transfer: "ems" })), null); // already handed off

  const full = newState("frank");
  full.revealed = ["f_incident", "f_address"];
  transferTurn(s, full, analysis({ transfer: "ems" }));
  assert.match(transferTurn(s, full, analysis({ handoff: ["f_incident", "f_address"] }))!, /Copy all of that/);
  // facts the caller never revealed can't be "briefed"
  const unk = newState("frank");
  unk.revealed = ["f_incident"];
  transferTurn(s, unk, analysis({ transfer: "ems" }));
  transferTurn(s, unk, analysis({ handoff: ["f_address"] }));
  assert.deepEqual(unk.transfer?.covered, []);
});

test("a caller at the edge for two turns hangs up once, then rings back angrier with what the dispatcher learned", () => {
  const s = getScenario("frank");
  const st = newState("frank", "hard");
  st.panic = 98;
  const first = applyRules(s, st, analysis({ tone: "harsh" }));
  assert.equal(first.hangUp, false);
  const second = applyRules(s, st, analysis({ tone: "harsh" }));
  assert.equal(second.hangUp, true);

  st.revealed = ["f_incident", "f_address"];
  st.firstRevealSec = { f_incident: 3, f_address: 20 };
  st.given = ["i_floor"];
  st.hungUp = true;
  const back = newCallbackState(st);
  assert.equal(back.callbackN, 1);
  assert.ok(back.panic >= 75);
  assert.deepEqual(back.revealed, ["f_incident", "f_address"]);
  assert.deepEqual(back.given, ["i_floor"]);
  assert.equal(back.turnCount, 0);
  assert.equal(back.hungUp, undefined);
  // only one call-back: the second call can't hang up again
  back.panic = 99;
  applyRules(s, back, analysis({ tone: "harsh" }));
  assert.equal(applyRules(s, back, analysis({ tone: "harsh" })).hangUp, false);
});

test("a hang-up ends the turn in character, ahead of any caller model call", async () => {
  const realFetch = globalThis.fetch;
  const { error, warn } = console;
  process.env.GROQ_API_KEY = "test";
  let modelCalls = 0;
  // The analyser is down (503), so the tone is neutral; the caller model must never be reached.
  globalThis.fetch = (async (_u: unknown, init?: { body?: string }) => {
    if (init?.body?.includes('"stream":true')) modelCalls++;
    return new Response("down", { status: 503 });
  }) as typeof fetch;
  console.error = console.warn = () => {};
  try {
    const st = newState("frank", "hard");
    st.panic = 99;
    st.hotTurns = 1;
    st.turnCount = 2;
    const said: string[] = [];
    const r = await runTurn(st, "calm down", (t) => said.push(t));
    assert.ok(st.hungUp && r.end && st.wrapUp);
    assert.ok(said.join("").length > 5);
    assert.equal(modelCalls, 0);
  } finally {
    globalThis.fetch = realFetch;
    console.error = error;
    console.warn = warn;
  }
});

// ---------------------------------------------------------------------------
// Voice-aware panic
// ---------------------------------------------------------------------------
import { frameDb, mulawToLinear, summarize, voiceCue } from "../src/lib/voice-energy";

test("mu-law decoding: silence is quiet, a loud tone is loud, polarity is respected", () => {
  assert.equal(mulawToLinear(0xff), 0); // mu-law silence
  assert.ok(mulawToLinear(0x00) < -30000 && mulawToLinear(0x80) > 30000);
  assert.ok(frameDb(new Uint8Array(160).fill(0xff)) <= -60);
  const loud = Uint8Array.from({ length: 160 }, (_, i) => (i % 2 ? 0x05 : 0x85));
  const soft = Uint8Array.from({ length: 160 }, (_, i) => (i % 2 ? 0xe0 : 0x60));
  assert.ok(frameDb(loud) > -6);
  assert.ok(frameDb(soft) < frameDb(loud) - 15);
  assert.equal(frameDb([]), -90);
});

test("voice cues: shouting is relative to THIS dispatcher, rushing is words per voiced second", () => {
  const b = (t: number, db: number) => ({ t, db });
  const quiet = [b(0, -30), b(250, -28), b(500, -29), b(750, -31), b(1000, -30)];
  const stats = summarize(quiet, 0, 1500)!;
  assert.equal(stats.voicedMs, 1250);
  // learns a baseline from ordinary speech
  let base = voiceCue(4, stats, undefined);
  assert.equal(base.cue, null);
  base = voiceCue(4, stats, base.base);
  base = voiceCue(4, stats, base.base);
  assert.ok(base.base && base.base.n >= 3);
  // 15 dB louder than usual: shouting
  const shout = summarize([b(0, -15), b(250, -14), b(500, -15), b(750, -16)], 0, 1000)!;
  assert.equal(voiceCue(4, shout, base.base).cue, "loud");
  // the shout doesn't drag the baseline up
  assert.equal(voiceCue(4, shout, base.base).base?.n, base.base!.n);
  // 12 words in 1.25 s of speech: rushing
  assert.equal(voiceCue(12, stats, base.base).cue, "fast");
  // silence, or too little speech to judge, gives no cue
  assert.equal(voiceCue(4, summarize([b(0, -80)], 0, 500), base.base).cue, null);
  assert.equal(voiceCue(10, summarize([b(0, -20)], 0, 500), base.base).cue, null);
});

test("voice-aware panic: shouting and rushing raise panic on top of the words; counted for the board", () => {
  const s = getScenario("frank");
  const plain = newState("frank");
  const loud = newState("frank");
  const fast = newState("frank");
  for (const st of [plain, loud, fast]) applyRules(s, st, analysis({}));
  const p0 = plain.panic;
  applyRules(s, plain, analysis({ tone: "calm" }));
  applyRules(s, loud, analysis({ tone: "calm" }), "loud");
  applyRules(s, fast, analysis({ tone: "calm" }), "fast");
  assert.ok(loud.panic > plain.panic && fast.panic > plain.panic && loud.panic > fast.panic);
  assert.equal(loud.loudTurns, 1);
  assert.equal(fast.fastTurns, 1);
  assert.ok(plain.panic < p0 + 1);
});

// ---------------------------------------------------------------------------
// Weak-spot coaching & trainer roll-up
// ---------------------------------------------------------------------------
import { cleanTeamCode, newTeamCode, rollUp, weakSpots, type CallSummary } from "../src/lib/coaching";
import { recommend } from "../src/lib/coach-pick";

const bd = (loc: number, haz: number) => [
  { label: "Location", points: loc, max: 30 },
  { label: "Hazards", points: haz, max: 15 },
  { label: "Caller control", points: 5, max: 7 },
  { label: "Handoff (bonus)", points: 0, max: 10 },
];
const call = (player: string, score: number, day: string, breakdown = bd(25, 5), scenario = "frank"): CallSummary => ({
  id: `${player}-${day}-${score}`, scenario_id: scenario, player, score, created_at: `${day}T12:00:00Z`, breakdown, badges: [],
});

test("weak spots: lowest percentage first, bonus rows ignored, old max values tolerated", () => {
  const w = weakSpots([{ breakdown: bd(25, 5) }, { breakdown: bd(27, 6) }]);
  assert.equal(w[0].label, "Hazards");
  assert.equal(w[0].pct, 37);
  assert.ok(!w.some((x) => /bonus/i.test(x.label)));
  assert.deepEqual(weakSpots([{ breakdown: null }]), []);
});

test("coaching recommends a caller that trains the weak skill, preferring a different one than last time", () => {
  const hazards = recommend("Hazards")!;
  assert.ok(["harold", "jess", "dana", "tariq", "frank"].includes(hazards.id));
  const loc = recommend("Location")!;
  assert.ok(["tariq", "harold", "jess", "maya"].includes(loc.id), loc.id);
  assert.equal(recommend("Location", [loc.id])?.id === loc.id, false);
  assert.ok(!["noor"].includes(recommend("Caller control")!.id), "opt-in callers are never recommended");
  assert.equal(recommend("Handoff (bonus)"), null);
});

test("trainer roll-up: one row per nickname, lowest average first, trend, weakest skill, streak", () => {
  const calls: CallSummary[] = [
    call("Sam", 40, "2027-01-04"), call("sam", 45, "2027-01-05"), call("Sam", 50, "2027-01-06"), call("Sam", 70, "2027-01-07"), call("Sam", 75, "2027-01-08"), call("Sam", 80, "2027-01-09"),
    call("Ria", 90, "2027-01-08", bd(30, 15)), call("Ria", 88, "2027-01-09", bd(30, 15)),
    { ...call("", 99, "2027-01-09"), player: null },
  ];
  const rows = rollUp(calls, "2027-01-09");
  assert.deepEqual(rows.map((r) => r.player), ["Sam", "Ria"]); // 60 avg before 89; anonymous calls skipped
  const sam = rows[0];
  assert.equal(sam.calls, 6);
  assert.equal(sam.avg, 60);
  assert.equal(sam.best, 80);
  assert.equal(sam.trend, 75 - 45 + 0); // avg(70,75,80)=75 vs avg(40,45,50)=45 -> +30
  assert.equal(sam.streak, 6);
  assert.equal(sam.weakest?.label, "Hazards");
  assert.equal(rows[1].trend, null); // too few calls to call a trend
  assert.ok(sam.scores.length <= 12);
});

test("trainer roll-up accepts timestamps as Date objects (the database driver returns them)", () => {
  const calls = [call("Lee", 70, "2027-01-08"), call("Lee", 80, "2027-01-09")].map((c) => ({
    ...c,
    created_at: new Date(c.created_at) as unknown as string,
  }));
  const [lee] = rollUp(calls, "2027-01-09");
  assert.equal(lee.calls, 2);
  assert.equal(lee.streak, 2);
  assert.equal(typeof lee.lastSeen, "string");
});

test("team codes are easy to read aloud and validated", () => {
  const code = newTeamCode();
  assert.match(code, /^[A-HJ-NP-Z2-9]{6}$/);
  assert.equal(cleanTeamCode(" ab c2d3 "), "ABC2D3");
  assert.equal(cleanTeamCode("ABCDE0"), null); // no zeros / O / 1 / I look-alikes
  assert.equal(cleanTeamCode(42), null);
});

test("new badges: patient ear, caught the slip, clean handoff, second chance", () => {
  const s = getScenario("tariq");
  const st = newState("tariq");
  st.turnCount = 6;
  st.panic = 40;
  st.panicSeries = [{ t: 0, panic: 70 }];
  st.corrected = ["t_address"];
  st.callbackN = 1;
  st.revealed = s.facts.filter((f) => f.critical).map((f) => f.id);
  st.transfer = { to: "ems", stage: "done", covered: [...st.revealed], asks: 1 };
  const got = callBadges(st, 72, 20);
  for (const id of ["patient-ear", "caught-slip", "clean-handoff", "second-chance"]) assert.ok(got.includes(id as never), id);
  st.talkOvers = 2;
  st.transfer = { to: "fire", stage: "done", covered: [...st.revealed], asks: 1 };
  const bad = callBadges(st, 72, 20);
  assert.ok(!bad.includes("patient-ear" as never) && !bad.includes("clean-handoff" as never));
});

test("creator keeps an unreliable-witness slip only where it makes sense, and sets an agency", () => {
  const d = draft() as ReturnType<typeof draft> & { agency?: string };
  d.agency = "fire";
  (d.facts[1] as { wrongFirst?: string }).wrongFirst = "the Shell on Pine and Fourth";
  (d.facts[2] as { wrongFirst?: string }).wrongFirst = "ignored on a hazard fact";
  (d.facts[0] as { wrongFirst?: string }).wrongFirst = "ignored on the volunteered fact";
  const s = buildScenario(d, "c0123456789abcdef");
  assert.equal(s.agency, "fire");
  assert.equal(s.facts[1].wrongFirst, "the Shell on Pine and Fourth");
  assert.equal(s.facts[2].wrongFirst, undefined);
  assert.equal(s.facts[0].wrongFirst, undefined);
  const noAgency = buildScenario(draft(), "c0123456789abcdef");
  assert.equal(noAgency.agency, "ems");
});

test("webhook with a non-form body is rejected, not a 500", async () => {
  const { readTwilioForm } = await import("../src/lib/twilio");
  const res = await readTwilioForm(new Request("https://x.test/api/voice", { method: "POST" }));
  assert.equal(res, null);
});

test("leaked model planning is never spoken", () => {
  let said = "";
  const f = leakFilter((t) => (said += t));
  for (const c of "I'm scared... please hurry...Okay.We need to respond to dispatcher maybe. (Note: End)") f.push(c);
  assert.equal(f.end(), said);
  assert.equal(said, "I'm scared... please hurry...Okay.");
});

test("normal caller speech passes through unchanged", () => {
  let said = "";
  const f = leakFilter((t) => (said += t));
  const line = "Oh god... we need help! She's not breathing. Please, 2.5 minutes is too long";
  for (const c of line) f.push(c);
  f.end();
  assert.equal(said, line);
});

const filtered = (chunks: string[]) => {
  let heard = "";
  const f = leakFilter((t) => (heard += t));
  chunks.forEach((c) => f.push(c));
  assert.equal(f.end(), heard);
  return heard;
};

test("a reply that says the same sentence again is only spoken once", () => {
  assert.equal(
    filtered(["She's gasping, not breathing normally.", "She's gasping, not breathing.", "She's gasping, not breathing."]),
    "She's gasping, not breathing normally.",
  );
  assert.equal(filtered(["Thank you, yes. I'm staying on line.", "Got it. I'm staying on line."]), "Thank you, yes. I'm staying on line. Got it.");
});

test("short panicked repeats and different sentences are kept", () => {
  assert.equal(filtered(["Please! Please! Help her."]), "Please! Please! Help her.");
  assert.equal(filtered(["She's not awake. She's not breathing."]), "She's not awake. She's not breathing.");
});

test("the caller never coaches the dispatcher, but can still say what they are doing", () => {
  assert.equal(filtered(["Okay, start compressions, hard and fast.", "Keep going, 30 compressions, then check breathing."]), "");
  assert.equal(filtered(["Okay... I'm pushing. Keep pushing? Help is coming, right?"]), "Okay... I'm pushing. Keep pushing? Help is coming, right?");
  assert.equal(filtered(["Please help me!", " Stay on the line."]), "Please help me!");
});
