// Groq client: a hung model must fall through to the next one instead of leaving dead air.
import { test } from "node:test";
import assert from "node:assert/strict";

process.env.GROQ_API_KEY = "test-key";
process.env.GROQ_TIMEOUT_MS = "50";

const sse = (text: string) =>
  new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\ndata: [DONE]\n\n`, { status: 200 });

test("a model that never responds times out and the next model answers", async () => {
  const { streamChat } = await import("../src/lib/groq");
  const real = globalThis.fetch;
  const models: string[] = [];
  globalThis.fetch = ((_url: unknown, init: RequestInit) => {
    const model = JSON.parse(String(init.body)).model as string;
    models.push(model);
    if (models.length === 1) {
      return new Promise((_res, rej) => init.signal?.addEventListener("abort", () => rej(new DOMException("aborted", "AbortError"))));
    }
    return Promise.resolve(sse("hello"));
  }) as typeof fetch;
  try {
    const out = await streamChat([{ role: "user", content: "hi" }], () => {});
    assert.equal(out, "hello");
    assert.equal(models.length, 2);
    assert.notEqual(models[0], models[1]);
  } finally {
    globalThis.fetch = real;
  }
});

test("a caller-side abort is not retried", async () => {
  const { streamChat } = await import("../src/lib/groq");
  const real = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = ((_url: unknown, init: RequestInit) => {
    calls++;
    return new Promise((_res, rej) => init.signal?.addEventListener("abort", () => rej(new DOMException("aborted", "AbortError"))));
  }) as typeof fetch;
  try {
    const ac = new AbortController();
    setTimeout(() => ac.abort(), 10);
    await assert.rejects(streamChat([{ role: "user", content: "hi" }], () => {}, { signal: ac.signal }));
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = real;
  }
});
