// With every model refusing, the caller must still answer what was asked.
import { test } from "node:test";
import assert from "node:assert/strict";
import { newState, runTurn, FALLBACK_LINE } from "../src/lib/engine";
import { SCENARIOS } from "../src/lib/scenarios";

process.env.GROQ_API_KEY = "test-key";

test("a call works with no model at all", async () => {
  const real = globalThis.fetch;
  globalThis.fetch = (() => Promise.resolve(new Response("quota", { status: 429 }))) as typeof fetch;
  try {
    const state = newState("frank");
    const said: string[] = [];
    for (const line of [
      "911, what is the address of your emergency?",
      "I'm right here with you. What is your address?",
      "Is she breathing?",
      "Push hard and fast in the center of her chest, start compressions.",
    ]) said.push((await runTurn(state, line, (t) => said.push(t))).reply);
    assert.ok(state.revealed.includes("f_address"));
    assert.ok(state.revealed.includes("f_breathing"));
    assert.ok(state.given.includes("i_cpr"));
    assert.ok(said.join(" ").includes("412 Alder"));
    assert.ok(!said.includes(FALLBACK_LINE));
  } finally {
    globalThis.fetch = real;
  }
});

test("every spoken caller survives a turn with no model", async () => {
  const real = globalThis.fetch;
  globalThis.fetch = (() => Promise.reject(new Error("offline"))) as typeof fetch;
  try {
    for (const s of SCENARIOS.filter((s) => s.mode !== "dtmf")) {
      const r = await runTurn(newState(s.id), "911, what is your emergency?");
      assert.ok(r.reply.length > 10, s.id);
      assert.notEqual(r.reply, FALLBACK_LINE, s.id);
    }
  } finally {
    globalThis.fetch = real;
  }
});
