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

test("after Groq fails, an optional second provider answers", async () => {
  process.env.FALLBACK_LLM_URL = "https://other.example/v1/chat/completions";
  process.env.FALLBACK_LLM_KEY = "k2";
  process.env.FALLBACK_LLM_MODEL = "other-model";
  const { streamChat } = await import("../src/lib/groq");
  const real = globalThis.fetch;
  const urls: string[] = [];
  globalThis.fetch = ((url: string) => {
    urls.push(String(url));
    return Promise.resolve(String(url).includes("other.example") ? sse("backup") : new Response("busy", { status: 429 }));
  }) as typeof fetch;
  try {
    const out = await streamChat([{ role: "user", content: "hi" }], () => {});
    assert.equal(out, "backup");
    assert.equal(urls.length, 5); // 4 Groq models, then the other provider
  } finally {
    globalThis.fetch = real;
    delete process.env.FALLBACK_LLM_URL;
  }
});

test("a retired model or rejected key still reaches the next one", async () => {
  const { streamChat } = await import("../src/lib/groq");
  const real = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = (() => Promise.resolve(++calls === 1 ? new Response("model not found", { status: 404 }) : sse("ok"))) as typeof fetch;
  try {
    assert.equal(await streamChat([{ role: "user", content: "hi" }], () => {}), "ok");
    assert.equal(calls, 2);
  } finally {
    globalThis.fetch = real;
  }
});

test("a model that asked us to wait is skipped on the next request", async () => {
  const { streamChat } = await import("../src/lib/groq");
  const real = globalThis.fetch;
  const models: string[] = [];
  globalThis.fetch = ((_u: unknown, init: RequestInit) => {
    models.push(JSON.parse(String(init.body)).model);
    return Promise.resolve(models.length === 1 ? new Response("quota", { status: 429, headers: { "retry-after": "600" } }) : sse("ok"));
  }) as typeof fetch;
  try {
    await streamChat([{ role: "user", content: "hi" }], () => {});
    await streamChat([{ role: "user", content: "hi" }], () => {});
    assert.equal(models.length, 3);
    assert.notEqual(models[2], models[0]);
  } finally {
    globalThis.fetch = real;
  }
});
