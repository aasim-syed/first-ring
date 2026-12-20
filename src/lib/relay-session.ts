// Handles one ConversationRelay WebSocket session. Transport-agnostic so the
// same code runs on Vercel (upgradeWebSocket) and in the local dev relay.
//
// Twilio -> us:  setup | prompt | interrupt | dtmf | error
// us -> Twilio:  text {token,last} | play | language | end
// Docs: https://www.twilio.com/docs/voice/conversationrelay/websocket-messages

import { addTurn, attachSid, getCall, saveState } from "./db";
import { getVoice } from "./db";
import { summarize, voiceCue } from "./voice-energy";
import { applyInterrupt, cutInLine, FALLBACK_LINE, runTurn, silenceNudge, type CallState } from "./engine";
import { eventSfx, setupSfx } from "./sfx";
import { scenarioOf } from "./scenarios";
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
  let turnInFlight = false;
  let lastCutInMs = 0;
  let lastReplyAt = 0; // when we last spoke: the dispatcher's utterance is the audio since then
  let silenceTimer: ReturnType<typeof setTimeout> | null = null;

  const send = (msg: object) => ws.send(JSON.stringify(msg));

  const clearSilence = () => {
    if (silenceTimer) clearTimeout(silenceTimer);
    silenceTimer = null;
  };

  /** Silence handling: if the dispatcher says nothing, the caller gets more anxious and eventually hangs up. */
  function armSilence(spokenWords = 0) {
    clearSilence();
    if (!env.silenceSec || ending || !callId) return;
    const ms = (env.silenceSec + (spokenWords ? spokenWords * 0.4 + 1 : 4)) * 1000;
    silenceTimer = setTimeout(() => {
      busy = busy.then(onSilence).catch((e) => console.error("silence", e));
    }, ms);
  }

  async function onSilence() {
    if (!state || !callId || ending) return;
    const id = callId;
    const { line, hangup, speech } = silenceNudge(state);
    // Keypad callers can't speak: the line reads their keypad answer aloud, the caption goes to the board.
    if (speech) send({ type: "text", token: speech, last: true });
    else if (scenarioOf(state).mode !== "dtmf") send({ type: "text", token: line, last: true });
    await Promise.all([addTurn(id, "caller", line, state.panic), saveState(id, state)]);
    if (hangup) {
      ending = true;
      setTimeout(() => send({ type: "end", handoffData: JSON.stringify({ reason: "caller_hung_up" }) }), 5000);
    } else {
      armSilence(line.split(/\s+/).length);
    }
  }

  ws.on("message", (raw) => {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      return;
    }
    clearSilence(); // the dispatcher is speaking (or about to), so the silence clock restarts
    // Partial transcripts (talk-over): react immediately, never queue behind a turn.
    if (msg.type === "prompt" && msg.last === false) {
      if (env.talkOver && state && !ending && !turnInFlight && String(msg.turnState ?? "") !== "start") {
        const line = cutInLine(state, String(msg.voicePrompt ?? ""), Date.now(), lastCutInMs);
        if (line) {
          lastCutInMs = Date.now();
          send({ type: "text", token: line, last: true });
        }
      }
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
    clearSilence();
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
        if (env.ambience) {
          const sfx = setupSfx(row.scenario_id);
          if (sfx) send(sfx);
        }
        armSilence(0);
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

        // Voice-aware panic: how loudly / quickly did the dispatcher just speak? (Media Streams fork, experimental)
        let cue = null;
        if (env.voiceAware) {
          try {
            const now = Date.now();
            const buckets = await getVoice(callId);
            const v = voiceCue(text.split(/\s+/).length, summarize(buckets, Math.max(lastReplyAt, now - 12000), now), state.voiceBase);
            cue = v.cue;
            state.voiceBase = v.base;
          } catch (err) {
            console.error("voice cue", err); // never let audio analysis break the call
          }
        }

        const firedBefore = new Set(state.firedEvents);
        turnInFlight = true;
        let result;
        try {
          result = await runTurn(state, text, (token) => send({ type: "text", token, last: false }), detected, cue);
        } finally {
          turnInFlight = false;
        }
        // Keypad caller: TTS reads the keypad answer aloud (the full caption is stored as the caller's turn).
        send({ type: "text", token: result.speech ?? "", last: true });
        lastReplyAt = Date.now();
        if (env.ambience) {
          for (const id of state.firedEvents.filter((e) => !firedBefore.has(e))) {
            const sfx = eventSfx(id);
            if (sfx) send(sfx);
          }
        }

        await Promise.all([
          addTurn(callId, "caller", result.reply, state.panic, result.latencyMs),
          saveState(callId, state),
        ]);

        if (result.end) {
          ending = true;
          // Let the final line play out, then hang up via the <Connect action>.
          const hung = !!state.hungUp;
          setTimeout(() => send({ type: "end", handoffData: JSON.stringify({ reason: hung ? "caller_hung_up" : "complete" }) }), hung ? 4000 : 7000);
        } else {
          armSilence(result.reply.split(/\s+/).length);
        }
        return;
      }

      case "interrupt": {
        if (!state || !callId) return;
        // Twilio's field is `utteranceUntilInterrupt` (we used to read a misspelt name, so trimming never ran).
        applyInterrupt(state, String(msg.utteranceUntilInterrupt ?? msg.utteranceUntilInterrupted ?? ""));
        await saveState(callId, state);
        return;
      }

      case "dtmf": {
        // Keys the trainee presses. Nothing is scored on them; receiving one just keeps the silence clock honest.
        return;
      }

      case "error": {
        console.error("ConversationRelay error", msg);
        return;
      }
    }
  }
}
