// Handles one ConversationRelay WebSocket session. Transport-agnostic so the
// same code runs on Vercel (upgradeWebSocket) and in the local dev relay.
//
// Twilio -> us:  setup | prompt | interrupt | dtmf | error
// us -> Twilio:  text {token,last} | end
// Docs: https://www.twilio.com/docs/voice/conversationrelay/websocket-messages

import { addTurn, attachSid, getCall, saveState } from "./db";
import { applyInterrupt, FALLBACK_LINE, runTurn, type CallState } from "./engine";
import { finalizeCall } from "./finalize";
import { verifyCallId } from "./twilio";
import { DEFAULT_LANG, langFromTag, switchMessage } from "./languages";
import { env } from "./env";

export type Socket = {
  send(data: string): void;
  close(): void;
  on(event: "message", cb: (data: unknown) => void): void;
  on(event: "close", cb: () => void): void;
};

export function handleRelaySocket(ws: Socket) {
  let callId: string | null = null;
  let state: CallState | null = null;
  let busy: Promise<void> = Promise.resolve();
  let ending = false;

  const send = (msg: object) => ws.send(JSON.stringify(msg));

  ws.on("message", (raw) => {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      return;
    }
    // Serialise turns so state is never mutated concurrently.
    busy = busy.then(() => onMessage(msg)).catch((err) => {
      console.error("relay error", err);
      // A DB/network hiccup mid-call: stay in character instead of dead air.
      if (callId && !ending && msg.type === "prompt") {
        send({ type: "text", token: FALLBACK_LINE, last: true });
      }
    });
  });

  ws.on("close", () => {
    if (callId) {
      const id = callId;
      busy.finally(() => finalizeCall(id).catch((e) => console.error("finalize", e)));
    }
  });

  async function onMessage(msg: Record<string, unknown>) {
    switch (msg.type) {
      case "setup": {
        const p = (msg.customParameters ?? {}) as Record<string, string>;
        if (!p.callId || !verifyCallId(p.callId, p.sig)) {
          console.warn("relay: bad signature");
          ws.close();
          return;
        }
        const row = await getCall(p.callId);
        if (!row?.state) return ws.close();
        callId = row.id;
        state = row.state;
        if (typeof msg.callSid === "string") await attachSid(row.id, msg.callSid);
        await saveState(row.id, state);
        return;
      }

      case "prompt": {
        if (!state || !callId || ending) return;
        const text = String(msg.voicePrompt ?? "").trim();
        if (!text) return;
        await addTurn(callId, "dispatcher", text, state.panic);

        // Auto language: Twilio tags each prompt with the detected language ("multi" STT).
        const detected = env.autoLanguage ? langFromTag(msg.lang) : null;
        if (detected && detected !== (state.lang ?? DEFAULT_LANG)) {
          send(switchMessage(detected));
        }

        const result = await runTurn(state, text, (token) => send({ type: "text", token, last: false }), detected);
        send({ type: "text", token: "", last: true });

        await Promise.all([
          addTurn(callId, "caller", result.reply, state.panic, result.latencyMs),
          saveState(callId, state),
        ]);

        if (result.end) {
          ending = true;
          // Let the final line play out, then hang up via the <Connect action>.
          setTimeout(() => send({ type: "end", handoffData: JSON.stringify({ reason: "complete" }) }), 7000);
        }
        return;
      }

      case "interrupt": {
        if (!state || !callId) return;
        applyInterrupt(state, String(msg.utteranceUntilInterrupted ?? ""));
        await saveState(callId, state);
        return;
      }

      case "dtmf": {
        // Reserved for the "Maya" scenario (press 1 = yes, 2 = no).
        return;
      }

      case "error": {
        console.error("ConversationRelay error", msg);
        return;
      }
    }
  }
}
