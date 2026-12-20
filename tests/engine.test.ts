// Deterministic engine tests: no LLM or network needed.
// Run with: pnpm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { newState, scoreCall, speakable, applyInterrupt } from "../src/lib/engine";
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
import { applyRules, isRealEmergency, runTurn, FALLBACK_LINE, type Analysis } from "../src/lib/engine";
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
    assert.equal(r.reply, FALLBACK_LINE);
    assert.deepEqual(tokens, [FALLBACK_LINE]);
    assert.equal(r.end, false);
    assert.equal(st.history.at(-1)?.content, FALLBACK_LINE);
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
