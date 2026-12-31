import { env } from "./env";

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

const URL = "https://api.groq.com/openai/v1/chat/completions";

// Groq's free tier rate-limits PER MODEL (~7k input tokens/min). When the
// primary model is busy, down, retired or refused, fall through to the next one.
const FALLBACKS = ["qwen/qwen3.8-27b", "openai/gpt-oss-120b", "openai/gpt-oss-20b", "openai/gpt-oss-safeguard-20b"];
// Each model has its own free quota, so more of them means more calls before anything runs out.
const GEMINI_EXTRAS = ["gemini-3.1-flash-lite", "gemini-flash-lite-latest"];

type Target = { url: string; key: string; model: string; extra: Record<string, unknown> };

function chain(primary: string): Target[] {
  const groq: Target[] = [primary, ...FALLBACKS.filter((m) => m !== primary)].map((model) => ({
    url: URL,
    key: env.groqKey,
    model,
    extra: effort(model),
  }));
  // Optional last resort on a DIFFERENT provider (any OpenAI-compatible endpoint), so a Groq
  // key-wide rate limit or outage doesn't take every call down.
  const { FALLBACK_LLM_URL: url, FALLBACK_LLM_KEY: key, FALLBACK_LLM_MODEL: model } = process.env;
  if (url && key && model) {
    const models = url.includes("generativelanguage.googleapis.com") ? [...new Set([model, ...GEMINI_EXTRAS])] : [model];
    groq.push(...models.map((m) => ({ url, key, model: m, extra: {} })));
  }
  return groq;
}

/** Turn off / minimise "thinking" for low latency. */
function effort(model: string) {
  return model.startsWith("openai/gpt-oss") ? { reasoning_effort: "low" } : { reasoning_effort: "none" };
}

// Per-attempt wait for Groq's response headers. A hung model must not leave the
// caller in dead air: after this, we abort and fall through to the next model.
const FIRST_BYTE_MS = Number(process.env.GROQ_TIMEOUT_MS || 4000);

// A model that says "retry after N seconds" is skipped until then (capped), so callers don't wait on it.
const resting = new Map<string, number>();

async function post(body: Record<string, unknown>, primary: string, signal?: AbortSignal) {
  let lastErr = "";
  for (const { url, key, model, extra } of chain(primary)) {
    if (signal?.aborted) throw new Error("Groq: aborted");
    if ((resting.get(model) ?? 0) > Date.now()) {
      lastErr ||= `Groq 429 (${model}): resting`;
      continue;
    }
    const timer = new AbortController();
    const timeout = setTimeout(() => timer.abort(), FIRST_BYTE_MS);
    const combined = signal ? AbortSignal.any([signal, timer.signal]) : timer.signal;
    let res: Response;
    try {
      res = await fetch(url, {
        method: "POST",
        signal: combined,
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, model, ...extra }),
      });
    } catch (err) {
      clearTimeout(timeout);
      if (signal?.aborted) throw err; // the caller cancelled: don't retry
      lastErr = `Groq ${timer.signal.aborted ? `timeout after ${FIRST_BYTE_MS}ms` : "network error"} (${model})`;
      console.warn(`groq: ${lastErr}, trying next model`);
      continue;
    }
    clearTimeout(timeout); // headers arrived; let the stream run
    if (res.ok) return res;
    const wait = Number(res.headers.get("retry-after"));
    if (res.status === 429 && wait > 0) resting.set(model, Date.now() + Math.min(wait, 300) * 1000);
    lastErr = `Groq ${res.status} (${model}): ${await res.text().catch(() => "")}`;
    console.warn(`groq: ${model} returned ${res.status}, trying next model`);
  }
  throw new Error(lastErr);
}

/** Streams a chat completion from Groq, calling onToken for each text delta. Returns full text. */
export async function streamChat(
  messages: ChatMessage[],
  onToken: (t: string) => void,
  opts: { model?: string; maxTokens?: number; temperature?: number; signal?: AbortSignal } = {},
): Promise<string> {
  const res = await post(
    { messages, stream: true, max_tokens: opts.maxTokens ?? 160, temperature: opts.temperature ?? 0.8 },
    opts.model ?? env.callerModel,
    opts.signal,
  );
  if (!res.body) throw new Error("Groq: empty stream");

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let full = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const data = trimmed.slice(5).trim();
      if (data === "[DONE]") return full;
      try {
        // Only `content` is spoken; reasoning (if any) arrives in a separate field.
        const delta: string | undefined = JSON.parse(data).choices?.[0]?.delta?.content;
        if (delta) {
          full += delta;
          onToken(delta);
        }
      } catch {
        // partial / keep-alive line; ignore
      }
    }
  }
  return full;
}

/** Non-streaming JSON-mode completion. */
export async function jsonChat<T>(
  messages: ChatMessage[],
  opts: { model?: string; maxTokens?: number } = {},
): Promise<T> {
  const res = await post(
    { messages, temperature: 0, max_tokens: opts.maxTokens ?? 300, response_format: { type: "json_object" } },
    opts.model ?? env.fastModel,
  );
  const body = await res.json();
  return JSON.parse(body.choices[0].message.content) as T;
}
