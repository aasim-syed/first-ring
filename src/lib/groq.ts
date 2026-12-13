import { env } from "./env";

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

const URL = "https://api.groq.com/openai/v1/chat/completions";

/** Streams a chat completion from Groq, calling onToken for each text delta. Returns full text. */
export async function streamChat(
  messages: ChatMessage[],
  onToken: (t: string) => void,
  opts: { model?: string; maxTokens?: number; temperature?: number; signal?: AbortSignal } = {},
): Promise<string> {
  const res = await fetch(URL, {
    method: "POST",
    signal: opts.signal,
    headers: { Authorization: `Bearer ${env.groqKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: opts.model ?? env.callerModel,
      messages,
      stream: true,
      max_tokens: opts.maxTokens ?? 120,
      temperature: opts.temperature ?? 0.8,
    }),
  });
  if (!res.ok || !res.body) {
    throw new Error(`Groq ${res.status}: ${await res.text().catch(() => "")}`);
  }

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
  const res = await fetch(URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${env.groqKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: opts.model ?? env.fastModel,
      messages,
      temperature: 0,
      max_tokens: opts.maxTokens ?? 200,
      response_format: { type: "json_object" },
    }),
  });
  if (!res.ok) throw new Error(`Groq ${res.status}: ${await res.text().catch(() => "")}`);
  const body = await res.json();
  return JSON.parse(body.choices[0].message.content) as T;
}
