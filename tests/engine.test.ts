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
