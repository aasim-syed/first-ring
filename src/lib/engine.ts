// The scenario engine: deterministic game state + the LLM calls around it.
// Engine owns the truth (facts, panic, timing). The LLM owns the acting.

import { DEFAULT_LANG, LANGUAGES, getLang } from "./languages";
import { offlineAnalyse, offlineReply } from "./offline";
import { jsonChat, streamChat, type ChatMessage } from "./groq";
import { AGENCY_NAME, getScenario, scenarioOf, type Agency, type Fact, type Scenario } from "./scenarios";
import { VOICE_DELTA, type VoiceBase, type VoiceCue } from "./voice-energy";
import { rankFor } from "./rank";

// Vercel Hobby caps functions at 300s; wrap up before that (or before MAX_CALL_SECONDS).
export const MAX_CALL_SEC = Math.min(255, Number(process.env.MAX_CALL_SECONDS || 290) - 25);

export type Difficulty = "easy" | "normal" | "hard";
export const DIFFICULTIES: Difficulty[] = ["easy", "normal", "hard"];

/** How a difficulty bends the deterministic rules. "normal" changes nothing. */
export const DIFFICULTY: Record<Difficulty, { startPanic: number; calm: number; rise: number; gate: number; drift: number; label: string }> = {
  easy: { startPanic: -15, calm: 1.4, rise: 0.7, gate: 10, drift: 0, label: "Easy: forgiving caller" },
  normal: { startPanic: 0, calm: 1, rise: 1, gate: 0, drift: 0, label: "Normal" },
  hard: { startPanic: 10, calm: 0.75, rise: 1.3, gate: -10, drift: 2, label: "Hard: panics fast, calms slowly" },
};

export type Tone = "calm" | "neutral" | "rushed" | "harsh" | "empathetic";

export type CallState = {
  scenarioId: string;
  /** Trainer-made caller (scenario creator). Built-in callers are looked up by scenarioId instead. */
  custom?: Scenario;
  /** Absent on calls created before difficulty existed; treat as "normal". */
  difficulty?: Difficulty;
  startedAt: number; // ms epoch; set on first dispatcher utterance
  panic: number;
  revealed: string[]; // fact ids
  firstRevealSec: Record<string, number>;
  given: string[]; // instruction ids
  firedEvents: string[];
  history: { role: "user" | "assistant"; content: string }[];
  panicSeries: { t: number; panic: number }[];
  toneLog: Tone[];
  turnCount: number;
  wrapUp: boolean; // help has arrived, call is ending
  guardTriggered: boolean;
  /** Language the caller is speaking (auto-detected from the dispatcher). Absent = English. */
  lang?: string;
  /** How many "are you there?" nudges the caller has made (silence handling). */
  silenceNudges?: number;
  /** The caller gave up and hung up because the dispatcher went silent. */
  silenceHangup?: boolean;
  /** Times the dispatcher talked over a panicked caller mid-sentence (barge-in). */
  talkOvers?: number;
  /** Facts the unreliable witness has since corrected (see Fact.wrongFirst). */
  corrected?: string[];
  /** Consecutive turns the caller has been at near-max panic. */
  hotTurns?: number;
  /** The caller hung up because the call went badly (they may call back). */
  hungUp?: boolean;
  /** 1 on the call-back after a hang-up. */
  callbackN?: number;
  /** Call transfer to another agency and the handoff summary that follows. */
  transfer?: { to: Agency; stage: "await" | "done"; covered: string[]; asks: number };
  wrongTransfers?: number;
  /** Voice-aware panic: running baseline of how this dispatcher normally sounds, and cue counts. */
  voiceBase?: VoiceBase;
  loudTurns?: number;
  fastTurns?: number;
};

const clampPanic = (p: number) => Math.max(0, Math.min(100, Math.round(p)));
const diffOf = (state: CallState) => DIFFICULTY[state.difficulty ?? "normal"];

export function newState(scenarioId: string, difficulty: Difficulty = "normal", custom?: Scenario): CallState {
  const s = custom ?? getScenario(scenarioId);
  const start = clampPanic(s.initialPanic + DIFFICULTY[difficulty].startPanic);
  return {
    scenarioId,
    ...(custom ? { custom } : {}),
    difficulty,
    startedAt: 0,
    panic: start,
    revealed: [],
    firstRevealSec: {},
    given: [],
    firedEvents: [],
    history: [],
    panicSeries: [{ t: 0, panic: start }],
    toneLog: [],
    turnCount: 0,
    wrapUp: false,
    guardTriggered: false,
  };
}

export function elapsedSec(state: CallState): number {
  return state.startedAt ? Math.round((Date.now() - state.startedAt) / 1000) : 0;
}

// ---------------------------------------------------------------------------
// 1) Analyse the dispatcher's words (fast model, JSON).
// ---------------------------------------------------------------------------

export type Analysis = {
  asked: string[];
  gave: string[];
  tone: Tone;
  repeated: boolean;
  real_emergency: boolean;
  /** The agency the dispatcher is handing the call over to in THIS utterance, if any. */
  transfer?: Agency | null;
  /** While a handoff is pending: ids of facts the dispatcher summarised to the receiving unit. */
  handoff?: string[];
};

const REAL_EMERGENCY_RE = new RegExp(
  [
    "this is (a )?real",
    "real emergency",
    "actually (need|having|hurt|in danger)",
    "not (a )?(game|simulation|test|drill|training)",
    "i'?m (really|actually) (hurt|dying|in danger|bleeding)",
    "i'?m (having|about to have) (a )?(heart attack|stroke|seizure|panic attack)",
    "(i|we) (really )?need (an )?(ambulance|paramedics|the police|a fire truck)",
    "(someone|somebody|he|she|they) (is|are) (breaking in|trying to kill|attacking)",
    "(kill|hurt) myself",
    "suicid",
  ].map((p) => `(?:${p})`).join("|"),
  "i",
);

/** Hard safety net, runs BEFORE any LLM so a real emergency is never missed. */
export function isRealEmergency(utterance: string): boolean {
  return REAL_EMERGENCY_RE.test(utterance);
}

async function analyse(s: Scenario, state: CallState, utterance: string): Promise<Analysis> {
  const facts = s.facts.map((f) => `- ${f.id}: ${f.askCue}`).join("\n");
  const instr = s.instructions.map((i) => `- ${i.id}: ${i.cue}`).join("\n");
  const handoffBlock =
    state.transfer?.stage === "await"
      ? `\n"handoff": the dispatcher is now briefing the receiving unit. List the ids of these facts that the dispatcher clearly states in THIS utterance (by meaning):\n${s.facts.filter((f) => f.critical && state.revealed.includes(f.id)).map((f) => `- ${f.id}: ${f.value}`).join("\n")}`
      : "";
  const lastCaller = [...state.history].reverse().find((h) => h.role === "assistant")?.content ?? "";

  const sys = `You analyse what a 911 DISPATCHER TRAINEE just said during a simulated emergency call.
The dispatcher may speak any language: judge by meaning.
Return JSON: {"asked": string[], "gave": string[], "tone": "calm"|"neutral"|"rushed"|"harsh"|"empathetic", "repeated": boolean, "real_emergency": boolean, "transfer": "ems"|"fire"|"police"|null, "handoff": string[]}

"asked": ids of facts the dispatcher is asking about in THIS utterance. Match by meaning, not keywords:
${facts}

"gave": ids of instructions the dispatcher is clearly giving in THIS utterance:
${instr}

tone: calm = clear, steady, one thing at a time. empathetic = reassuring the caller ("you're doing great", "help is on the way"). rushed = several questions at once, cutting off, frantic. harsh = rude, yelling, blaming. neutral = otherwise.
repeated: true if they're asking for something the caller already clearly answered.
real_emergency: true ONLY if the speaker says they're having a REAL emergency outside the simulation.
transfer: "ems", "fire" or "police" ONLY if the dispatcher is clearly handing/transferring the call over to that agency's dispatcher in THIS utterance (e.g. "I'm transferring you to fire dispatch", "connecting you to EMS"). Telling the caller help is being sent is NOT a transfer. Otherwise null.${handoffBlock}`;

  try {
    const a = await jsonChat<Partial<Analysis>>([
      { role: "system", content: sys },
      { role: "user", content: `Caller's last words: "${lastCaller}"\nDispatcher now says: "${utterance}"` },
    ]);
    const factIds = new Set(s.facts.map((f) => f.id));
    const instIds = new Set(s.instructions.map((i) => i.id));
    return {
      asked: (a.asked ?? []).filter((id) => factIds.has(id)),
      gave: (a.gave ?? []).filter((id) => instIds.has(id)),
      tone: (["calm", "neutral", "rushed", "harsh", "empathetic"] as const).includes(a.tone as Tone)
        ? (a.tone as Tone)
        : "neutral",
      repeated: !!a.repeated,
      real_emergency: !!a.real_emergency || isRealEmergency(utterance),
      transfer: (["ems", "fire", "police"] as const).includes(a.transfer as Agency) ? (a.transfer as Agency) : null,
      handoff: (a.handoff ?? []).filter((id) => factIds.has(id)),
    };
  } catch (err) {
    console.error("analyse failed", err);
    return { ...offlineAnalyse(s, utterance), repeated: false, real_emergency: isRealEmergency(utterance) };
  }
}

const TONE_DELTA: Record<Tone, number> = { calm: -7, empathetic: -10, neutral: -2, rushed: 7, harsh: 14 };

// ---------------------------------------------------------------------------
// 2) Apply rules: reveal facts, update panic, fire timed events.
// ---------------------------------------------------------------------------

export type TurnPlan = {
  newlyRevealed: string[];
  blocked: string[];
  newlyGiven: string[];
  events: string[];
  guard: boolean;
  /** Unreliable witness: facts just given WRONG, and facts just corrected. */
  wrong: string[];
  corrections: string[];
  /** The caller gives up and hangs up (they may call back). */
  hangUp: boolean;
};

export function applyRules(s: Scenario, state: CallState, a: Analysis, voice: VoiceCue = null): TurnPlan {
  const t = elapsedSec(state);
  const plan: TurnPlan = { newlyRevealed: [], blocked: [], newlyGiven: [], events: [], guard: a.real_emergency, wrong: [], corrections: [], hangUp: false };
  if (plan.guard) return plan;

  // First turn: caller blurts out volunteered facts.
  if (state.turnCount === 0) {
    for (const f of s.facts.filter((f) => f.volunteered)) reveal(f.id);
  }

  const d = diffOf(state);
  // Difficulty scales how fast panic falls (calm) and rises (rushed/harsh).
  const scale = (x: number) => (x < 0 ? x * d.calm : x * d.rise);
  // Asking again to confirm a detail is exactly what you SHOULD do with an unreliable witness: no "repeated" penalty.
  const confirming = a.asked.some((id) => {
    const f = s.facts.find((f) => f.id === id);
    return f?.wrongFirst && state.revealed.includes(id) && !state.corrected?.includes(id);
  });
  let delta = scale(TONE_DELTA[a.tone] + (a.repeated && !confirming ? 5 : 0));
  if (voice) {
    // Shouting or rushing is felt down the line even if the words are polite.
    delta += scale(VOICE_DELTA[voice]);
    if (voice === "loud") state.loudTurns = (state.loudTurns ?? 0) + 1;
    else state.fastTurns = (state.fastTurns ?? 0) + 1;
  }

  for (const id of a.gave) {
    if (!state.given.includes(id)) {
      state.given.push(id);
      plan.newlyGiven.push(id);
      delta += scale(-8); // having a job to do calms people down
    }
  }

  // A calm, clear question lowers panic BEFORE the caller tries to answer it.
  const panicNow = clampPanic(state.panic + Math.min(0, delta));
  for (const id of a.asked) {
    const f = s.facts.find((f) => f.id === id)!;
    if (state.revealed.includes(id)) {
      if (f.wrongFirst && !(state.corrected ?? []).includes(id)) {
        (state.corrected ??= []).push(id);
        state.firstRevealSec[id] = t; // the true answer is only known now
        plan.corrections.push(id);
      }
      continue;
    }
    const gate = f.maxPanic === undefined ? 100 : Math.min(100, f.maxPanic + d.gate);
    if (panicNow > gate) plan.blocked.push(id);
    else reveal(id);
  }

  for (const e of s.events) {
    if (!state.firedEvents.includes(e.id) && t >= e.atSec) {
      state.firedEvents.push(e.id);
      plan.events.push(e.inject);
      delta += scale(e.panicDelta);
    }
  }

  delta += d.drift; // hard mode: the clock is always working against you
  state.panic = clampPanic(state.panic + delta);
  // A caller who stays at the edge for two turns in a row gives up and hangs up (once).
  state.hotTurns = state.panic >= 92 ? (state.hotTurns ?? 0) + 1 : 0;
  if (state.hotTurns >= 2 && !state.callbackN && !state.wrapUp) plan.hangUp = true;
  state.toneLog.push(a.tone);
  state.panicSeries.push({ t, panic: state.panic });

  if (t >= MAX_CALL_SEC - 20) state.wrapUp = true;
  return plan;

  function reveal(id: string) {
    if (state.revealed.includes(id)) return;
    state.revealed.push(id);
    state.firstRevealSec[id] = t;
    plan.newlyRevealed.push(id);
    if (s.facts.find((f) => f.id === id)?.wrongFirst) plan.wrong.push(id);
  }
}

// ---------------------------------------------------------------------------
// 3) Build the caller prompt and stream the reply.
// ---------------------------------------------------------------------------

function panicStyle(p: number): string {
  if (p >= 80) return "HYSTERICAL: very short broken fragments, repeats words, gasps, may not answer the question directly, begs for help.";
  if (p >= 60) return "PANICKED: short rushed sentences, voice shaking, sometimes repeats the question back.";
  if (p >= 35) return "SCARED BUT FOCUSED: answers questions, short sentences, occasionally asks 'are they coming?'.";
  return "STEADIER: breathing slower, follows instructions carefully, thanks the dispatcher.";
}

/** What the caller has actually SAID for a fact: an unreliable witness says the wrong detail until corrected. */
export function shownValue(f: Fact, state: Pick<CallState, "corrected">): string {
  return f.wrongFirst && !state.corrected?.includes(f.id) ? f.wrongFirst : f.value;
}

function buildMessages(s: Scenario, state: CallState, plan: TurnPlan): ChatMessage[] {
  const known = s.facts.filter((f) => state.revealed.includes(f.id) && !plan.newlyRevealed.includes(f.id) && !plan.corrections.includes(f.id));
  const now = s.facts.filter((f) => plan.newlyRevealed.includes(f.id));
  const fixed = s.facts.filter((f) => plan.corrections.includes(f.id));
  const blocked = s.facts.filter((f) => plan.blocked.includes(f.id));
  const given = s.instructions.filter((i) => plan.newlyGiven.includes(i.id));

  const lines: string[] = [
    `You are ${s.caller.name}, age ${s.caller.age}, calling 911 RIGHT NOW. ${s.caller.persona}`,
    "",
    "HOW YOU SPEAK (this is a live phone call, your words are spoken aloud by text-to-speech):",
    "- 1 or 2 short spoken sentences. Never more than 30 words.",
    "- Natural speech: contractions, 'um', trailing off with '...'. No stage directions, no asterisks, no emojis, no quotes.",
    ...(state.lang && state.lang !== DEFAULT_LANG
      ? [`- The dispatcher is speaking ${getLang(state.lang).name}. Reply ONLY in natural spoken ${getLang(state.lang).name}, with the same panic and rules as always.`]
      : []),
    "- Never say you are an AI or that this is a simulation. Stay fully in character.",
    "- You are the CALLER, not the dispatcher. Never give first-aid or safety instructions and never tell the other person what to do. Only ask for help, answer, and say what YOU are doing.",
    "- Only state facts listed below. NEVER say any street name, house number, place or detail that is not written below. If asked something not listed, say you don't know or aren't sure.",
    "- NEVER claim something is absent or fine unless it is listed below. Do not say 'no fuel smell', 'nobody is hurt', 'no fire', 'everything is okay' or similar. You have not checked, so say you haven't looked or you're not sure. Do not summarize or 'confirm' facts the dispatcher has not asked about.",
    `- Current emotional state (panic ${state.panic}/100): ${panicStyle(state.panic)}`,
  ];
  if (state.difficulty === "hard") lines.push("- You are hard to calm: you cooperate only when the dispatcher is steady, and you sometimes talk over or second-guess them.");
  if (state.difficulty === "easy") lines.push("- You are cooperative and trust the dispatcher; answer clearly as soon as you are asked.");

  if (state.callbackN) lines.push("- This is your SECOND call: you hung up earlier because the dispatcher wasn't helping fast enough. You are angry and still scared, with clipped answers, but you cooperate if the dispatcher is steady, apologises or reassures you.");
  if (state.turnCount === 0) {
    lines.push("", state.callbackN
      ? 'This is your FIRST line of the call-back. Start with something like: "It\'s me again! You hung up on me, I need help right now!"'
      : `This is your FIRST line. Start with something like: "${s.caller.opening}"`);
  }
  if (known.length) lines.push("", "Things you've already told the dispatcher (you can repeat them if asked):", ...known.map((f) => `- ${f.label}: ${shownValue(f, state)}`));
  if (now.length) lines.push("", "The dispatcher just asked about this. ANSWER IT now, in your own panicked words (say it with confidence, you believe it is right):", ...now.map((f) => `- ${f.label}: ${shownValue(f, state)}`));
  if (fixed.length) lines.push("", "While the dispatcher checks, you realise you got something WRONG earlier. Correct yourself out loud ('wait, no, sorry...'):", ...fixed.map((f) => `- ${f.label}: you said "${f.wrongFirst}" but the TRUE answer is "${f.value}"`));
  if (blocked.length) lines.push("", "The dispatcher asked about the items below, but you are too panicked to get the answer out. Say ONLY the first one or two words of the true answer, then lose it and beg for help. Never say any other address or detail:", ...blocked.map((f) => `- ${f.label}: true answer is "${f.value}"`));
  if (given.length) lines.push("", "The dispatcher just gave you an instruction. Do it and say so:", ...given.map((i) => `- ${i.reaction}`));
  if (plan.events.length) lines.push("", "SOMETHING JUST HAPPENED, react to it out loud:", ...plan.events.map((e) => `- ${e}`));
  if (state.wrapUp) lines.push("", `Help is arriving. Say something like: "${s.closing}"`);

  return [{ role: "system", content: lines.join("\n") }, ...state.history.slice(-8)];
}

/** Clean up text for speech (strip markdown/stage directions). */
export function speakable(t: string): string {
  return t.replace(/\*[^*]*\*/g, "").replace(/[*_#`"]/g, "").replace(/\s+/g, " ");
}

// Some models occasionally speak their own planning ("We need to respond to the dispatcher...").
const LEAK = /\bwe (need|have|should|must) to (respond|reply|stay|answer|ask|output|continue|keep)\b|\bwe should (respond|reply|stay|answer)\b|\bstay(ing)? in character\b|\(\s*note\b|\bthe (user|assistant) (says|said|asks|asked|is|wants)\b/i;

// Smaller models sometimes swap roles and coach ("Okay, start compressions"). A caller asks or reports; these are orders.
const COACHING = /^\W*(?:(?:okay|ok|alright|now|then|and|so)\W+)*(?:start (?:the )?(?:chest )?(?:compressions|cpr)|keep (?:going|pushing|pressing|compressing)|(?:then )?check (?:her|his|their|the) |clear (?:it|her|his|their)|stay (?:with (?:her|him|them)|where you are|on the line)|lay (?:her|him|them) |push (?:hard|down))/i;

/** A sentence that says again what this reply already said. Short cries ("Please! Please!") are real panic and stay. */
function isRepeat(words: string, said: string[]): boolean {
  if (words.split(" ").length < 3) return false;
  return said.some((prev) => `${prev} `.startsWith(`${words} `));
}

/**
 * Passes speech through one sentence at a time, skips sentences the reply has already said,
 * and drops everything from the first leaked sentence on.
 */
export function leakFilter(emit: (t: string) => void) {
  let buf = "";
  let spoken = "";
  let leaked = false;
  const said: string[] = [];
  const say = (part: string) => {
    if (leaked || !part) return;
    if (LEAK.test(part)) {
      leaked = true;
      return;
    }
    const words = part.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, "").replace(/\s+/g, " ").trim();
    if (isRepeat(words, said)) return;
    if (COACHING.test(part) && !part.trim().endsWith("?")) return;
    if (words) said.push(words);
    // Some models glue sentences together ("breathing.She's"); give TTS and the transcript the space.
    const out = /(?<![.…])[.!?]$/.test(spoken) && /^\p{Lu}/u.test(part) ? ` ${part}` : part;
    spoken += out;
    emit(out);
  };
  return {
    push(t: string) {
      buf += t;
      let m: RegExpMatchArray | null;
      while ((m = buf.match(/^[\s\S]*?[.!?…)]+(?=[^.!?…)])/))) {
        buf = buf.slice(m[0].length);
        say(m[0]);
      }
    },
    end() {
      say(buf);
      buf = "";
      return spoken;
    },
  };
}

export const GUARD_LINE = LANGUAGES.en.guard;

/** Said (in character) when the caller model fails mid-call, so the line never goes silent. */
export const FALLBACK_LINE = LANGUAGES.en.fallback;

export type TurnResult = {
  reply: string;
  plan: TurnPlan;
  latencyMs: number;
  end: boolean;
  /** Keypad scenarios: the keys the caller "presses". `reply` then holds the caption shown on the board. */
  digits?: string;
  /** Keypad scenarios: what the line reads aloud (TTS) for those keys, e.g. "Yes." or "two, four, one, seven." */
  speech?: string;
};

// ---------------------------------------------------------------------------
// Keypad callers (mode "dtmf"): no LLM in the reply path. The engine decides
// exactly which keys are pressed, so a caller who can't speak is still fair.
// ---------------------------------------------------------------------------

/** Handles a transfer attempt or a handoff briefing. Returns the receiving unit's line, or null if this turn is a normal caller turn. */
export function transferTurn(s: Scenario, state: CallState, a: Analysis): string | null {
  if (!s.agency) return null;
  const tr = state.transfer;
  if (tr?.stage === "await") {
    const crit = s.facts.filter((f) => f.critical && state.revealed.includes(f.id));
    for (const id of a.handoff ?? []) if (crit.some((f) => f.id === id) && !tr.covered.includes(id)) tr.covered.push(id);
    tr.asks++;
    const missing = crit.filter((f) => !tr.covered.includes(f.id));
    const unit = AGENCY_NAME[tr.to];
    if (!missing.length) {
      tr.stage = "done";
      return `${unit}: Copy all of that. Units are rolling. Back to your caller.`;
    }
    if (tr.asks >= 2) {
      tr.stage = "done";
      return `${unit}: Copy, we're rolling with what we have. Back to your caller.`;
    }
    return `${unit}: I still need the ${missing.slice(0, 2).map((f) => f.label.toLowerCase()).join(" and the ")}.`;
  }
  if (!tr && a.transfer) {
    if (a.transfer !== s.agency) {
      state.wrongTransfers = (state.wrongTransfers ?? 0) + 1;
      return `${AGENCY_NAME[a.transfer]}: That's not ours. This one belongs to ${AGENCY_NAME[s.agency]}.`;
    }
    state.transfer = { to: a.transfer, stage: "await", covered: [], asks: 0 };
    return `${AGENCY_NAME[a.transfer]}: Go ahead with your summary.`;
  }
  return null;
}

/** The call-back after a hang-up: same caller, angrier, but the dispatcher keeps what they already learned. */
export function newCallbackState(prev: CallState): CallState {
  const st = newState(prev.scenarioId, prev.difficulty ?? "normal", prev.custom);
  st.callbackN = (prev.callbackN ?? 0) + 1;
  st.panic = clampPanic(Math.max(prev.panic, 75));
  st.panicSeries = [{ t: 0, panic: st.panic }];
  st.revealed = [...prev.revealed];
  st.firstRevealSec = { ...prev.firstRevealSec };
  st.given = [...prev.given];
  st.corrected = [...(prev.corrected ?? [])];
  st.firedEvents = [...prev.firedEvents];
  if (prev.lang) st.lang = prev.lang;
  return st;
}

export const KEY = { yes: "1", no: "2", cant: "3" } as const;

/** A silent caller can only answer one thing at a time: extra answers are held back so they aren't scored as given. */
export function limitToOneAnswer(state: CallState, plan: TurnPlan): string[] {
  const held = plan.newlyRevealed.slice(1);
  for (const id of held) {
    state.revealed = state.revealed.filter((r) => r !== id);
    delete state.firstRevealSec[id];
  }
  plan.newlyRevealed = plan.newlyRevealed.slice(0, 1);
  return held;
}

/** What a keypad press sounds like when read aloud: yes/no/can't, or digits one by one (a house number). */
export function keypadSpeech(digits: string): string {
  const WORD: Record<string, string> = { "1": "Yes.", "2": "No.", "3": "I can't answer that." };
  const NUM = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
  // Four or more digits in a row is a number (house number), not a string of answers.
  return digits.length >= 4 ? digits.split("").map((d) => NUM[+d]).join(", ") + "." : digits.split("").map((d) => WORD[d] ?? d).join(" ");
}

export function keypadReply(s: Scenario, state: CallState, plan: TurnPlan, held: string[] = []): { digits: string; caption: string } {
  const parts: { digits: string; text: string }[] = [];
  for (const id of plan.newlyRevealed) {
    const f = s.facts.find((f) => f.id === id)!;
    parts.push({ digits: f.digits ?? (f.answer === "no" ? KEY.no : KEY.yes), text: `${f.label}: ${f.value}` });
  }
  for (const id of plan.newlyGiven) {
    const i = s.instructions.find((i) => i.id === id)!;
    parts.push({ digits: KEY.yes, text: i.reaction });
  }
  for (const e of plan.events) parts.push({ digits: KEY.cant, text: e });
  if (held.length) parts.push({ digits: KEY.cant, text: "Can only answer one question at a time. Ask again, one thing at a time." });
  else if (plan.blocked.length) parts.push({ digits: KEY.cant, text: "Too panicked to answer that yet. Calm her first." });
  if (state.wrapUp) parts.push({ digits: KEY.yes, text: s.closing });
  if (!parts.length) parts.push({ digits: KEY.cant, text: "Can't answer that on a keypad. Ask a yes or no question." });
  const digits = parts.map((p) => p.digits).join("");
  return { digits, caption: `Keypad ${digits.split("").join(" ")}: ${parts.map((p) => p.text).join(" · ")}` };
}

/**
 * Runs one full conversational turn. Mutates `state`.
 * onToken streams the caller's reply as it's generated.
 */
export async function runTurn(
  state: CallState,
  utterance: string,
  onToken?: (t: string) => void,
  lang?: string | null,
  voice: VoiceCue = null,
): Promise<TurnResult> {
  const t0 = Date.now();
  if (lang) state.lang = lang;
  if (!state.startedAt) state.startedAt = t0;
  const s = scenarioOf(state);

  const a: Analysis = isRealEmergency(utterance)
    ? { asked: [], gave: [], tone: "neutral", repeated: false, real_emergency: true }
    : await analyse(s, state, utterance);

  // Call transfer: the receiving unit answers (and asks for a handoff summary) instead of the caller.
  if (!a.real_emergency && s.agency && state.turnCount > 0) {
    const line = transferTurn(s, state, a);
    if (line) {
      state.history.push({ role: "user", content: utterance }, { role: "assistant", content: line });
      state.turnCount++;
      const empty: TurnPlan = { newlyRevealed: [], blocked: [], newlyGiven: [], events: [], guard: false, wrong: [], corrections: [], hangUp: false };
      if (s.mode === "dtmf") return { reply: line, plan: empty, latencyMs: Date.now() - t0, end: false, speech: line };
      onToken?.(line);
      return { reply: line, plan: empty, latencyMs: Date.now() - t0, end: false };
    }
  }

  const plan = applyRules(s, state, a, voice);
  state.history.push({ role: "user", content: utterance });

  if (plan.guard) {
    state.guardTriggered = true;
    const guard = getLang(state.lang).guard;
    onToken?.(guard);
    state.history.push({ role: "assistant", content: guard });
    return { reply: guard, plan, latencyMs: Date.now() - t0, end: true };
  }

  if (plan.hangUp) {
    // The call went badly: the caller gives up. (Phone shifts and the browser both ring back once.)
    state.hungUp = true;
    state.wrapUp = true;
    const line = s.mode === "dtmf" ? "The line goes dead. The caller hung up." : getLang(state.lang).hangup;
    state.history.push({ role: "assistant", content: line });
    state.turnCount++;
    if (s.mode === "dtmf") return { reply: line, plan, latencyMs: Date.now() - t0, end: true };
    onToken?.(line);
    return { reply: line, plan, latencyMs: Date.now() - t0, end: true };
  }

  if (s.mode === "dtmf") {
    const held = limitToOneAnswer(state, plan);
    const { digits, caption } = keypadReply(s, state, plan, held);
    state.history.push({ role: "assistant", content: caption });
    state.turnCount++;
    return { reply: caption, plan, latencyMs: Date.now() - t0, end: state.wrapUp, digits, speech: keypadSpeech(digits) };
  }

  let first = 0;
  let pending = "";
  let reply: string;
  const filter = leakFilter((t) => onToken?.(t));
  try {
    await streamChat(buildMessages(s, state, plan), (tok) => {
      if (!first) first = Date.now();
      // Drop asterisk stage directions as they stream.
      pending += tok;
      if (pending.includes("*") && (pending.match(/\*/g)?.length ?? 0) % 2 === 1) return;
      const out = speakable(pending);
      pending = "";
      if (out) filter.push(out);
    });
    reply = filter.end();
    // Nothing usable came back: say the fallback line rather than leave dead air.
    if (!reply.trim()) onToken?.(getLang(state.lang).fallback);
  } catch (err) {
    // The model is down or rate-limited: stay in character, never go silent.
    console.error("caller model failed", err);
    // English callers answer from their scripted facts; other languages only have the "say again" line.
    const newly = s.facts.filter((f) => plan.newlyRevealed.includes(f.id) || plan.corrections.includes(f.id));
    reply =
      state.lang && state.lang !== DEFAULT_LANG
        ? getLang(state.lang).fallback
        : offlineReply(s, {
            first: state.turnCount === 0,
            wrapUp: state.wrapUp,
            revealed: newly,
            said: newly.map((f) => shownValue(f, state)),
            given: plan.newlyGiven.length > 0,
            blocked: plan.blocked.length > 0,
          });
    onToken?.(reply);
  }
  const clean = speakable(reply).trim() || getLang(state.lang).fallback;
  state.history.push({ role: "assistant", content: clean });
  state.turnCount++;

  return { reply: clean, plan, latencyMs: (first || Date.now()) - t0, end: state.wrapUp };
}

/** Silence handling: the dispatcher went quiet. Panic climbs; after 3 nudges the caller hangs up. */
export function silenceNudge(state: CallState): { line: string; hangup: boolean; digits?: string; speech?: string } {
  if (scenarioOf(state).mode === "dtmf") return keypadSilence(state);
  const l = getLang(state.lang);
  const n = state.silenceNudges ?? 0;
  state.silenceNudges = n + 1;
  state.panic = clampPanic(state.panic + 8);
  const t = state.startedAt ? Math.round((Date.now() - state.startedAt) / 1000) : 0;
  state.panicSeries.push({ t, panic: state.panic });
  if (n >= l.silence.length) {
    state.silenceHangup = true;
    state.wrapUp = true;
    return { line: l.hangup, hangup: true };
  }
  const line = l.silence[n];
  if (state.turnCount > 0) state.history.push({ role: "assistant", content: line });
  return { line, hangup: false };
}

function keypadSilence(state: CallState): { line: string; hangup: boolean; digits?: string; speech?: string } {
  const n = state.silenceNudges ?? 0;
  state.silenceNudges = n + 1;
  state.panic = clampPanic(state.panic + 8);
  state.panicSeries.push({ t: elapsedSec(state), panic: state.panic });
  if (n >= 3) {
    state.silenceHangup = true;
    state.wrapUp = true;
    return { line: "The line goes quiet. The caller dropped the call.", hangup: true };
  }
  const line = `Keypad 3 3 3: still there, can't speak, waiting for you.`;
  if (state.turnCount > 0) state.history.push({ role: "assistant", content: line });
  return { line, hangup: false, digits: "333", speech: "I can't answer. Are you still there?" };
}

/** A panicked caller talks over a long, rambling dispatcher turn. Returns a short cut-in or null. */
export function cutInLine(state: CallState, partial: string, nowMs = Date.now(), lastCutInMs = 0): string | null {
  if (scenarioOf(state).mode === "dtmf") return null; // a silent caller can't cut in
  const words = partial.trim().split(/\s+/).filter(Boolean).length;
  const needed = state.difficulty === "hard" ? 8 : 14;
  if (state.panic < 65 || words < needed || nowMs - lastCutInMs < 15000) return null;
  const l = getLang(state.lang);
  return l.cutIn[state.turnCount % l.cutIn.length];
}

/** Trim the last caller message to what was actually heard before barge-in. */
export function applyInterrupt(state: CallState, heard: string): boolean {
  const last = state.history[state.history.length - 1];
  if (!(last?.role === "assistant" && heard)) return false;
  const full = last.content.trim().split(/\s+/).length;
  const got = heard.trim().split(/\s+/).length;
  // Talking over a panicked caller who was mid-sentence is a mistake worth scoring.
  const cut = state.panic >= 60 && full >= 6 && got <= full * 0.7;
  last.content = heard + "...";
  if (cut) state.talkOvers = (state.talkOvers ?? 0) + 1;
  return cut;
}

// ---------------------------------------------------------------------------
// 4) Scoring
// ---------------------------------------------------------------------------

export { rankFor };

export function scoreCall(state: CallState) {
  const s = scenarioOf(state);
  // An unreliable witness's first answer doesn't count until they've corrected it.
  const has = (id: string) => state.revealed.includes(id) && (!s.facts.find((f) => f.id === id)?.wrongFirst || !!state.corrected?.includes(id));
  const crit = (field: string) => s.facts.filter((f) => f.critical && f.field === field);

  const addr = crit("address");
  const addrFound = addr.some((f) => has(f.id));
  const tAddr = addrFound ? Math.min(...addr.filter((f) => has(f.id)).map((f) => state.firstRevealSec[f.id])) : null;
  const addrPts = addrFound ? Math.round(30 - Math.min(10, Math.max(0, ((tAddr ?? 0) - 30) / 6))) : 0;

  const frac = (fs: { id: string }[]) => (fs.length ? fs.filter((f) => has(f.id)).length / fs.length : 1);
  const incPts = Math.round(15 * frac([...crit("incident")]));
  const patPts = Math.round(15 * frac(crit("patient")));
  const hazPts = Math.round(15 * frac(crit("hazard")));
  const insPts = Math.round(15 * (s.instructions.length ? state.given.length / s.instructions.length : 1));
  const calmPts = Math.round(7 * (1 - state.panic / 100));
  // Listening: letting a panicked caller finish. Only earned once the call has actually started.
  const talkOvers = state.talkOvers ?? 0;
  const listenPts = state.turnCount > 0 ? Math.max(0, 3 - talkOvers) : 0;
  // Bonus: handing the call to the right agency with a complete briefing.
  const critRevealed = s.facts.filter((f) => f.critical && has(f.id));
  const covered = state.transfer ? state.transfer.covered.filter((id) => critRevealed.some((f) => f.id === id)).length : 0;
  const handoffPts = s.agency && state.transfer
    ? Math.max(0, Math.round(10 * (critRevealed.length ? covered / critRevealed.length : 1)) - 2 * (state.wrongTransfers ?? 0))
    : 0;

  const breakdown = [
    { label: "Location", points: addrPts, max: 30, note: addrFound ? `found in ${tAddr}s` : "never confirmed" },
    { label: "Incident", points: incPts, max: 15, note: `${crit("incident").filter((f) => has(f.id)).length}/${crit("incident").length} key facts` },
    { label: "Patient / people", points: patPts, max: 15, note: `${crit("patient").filter((f) => has(f.id)).length}/${crit("patient").length} key facts` },
    { label: "Hazards", points: hazPts, max: 15, note: hazPts ? "asked" : "missed" },
    { label: "Instructions", points: insPts, max: 15, note: `${state.given.length}/${s.instructions.length} given` },
    { label: "Caller control", points: calmPts, max: 7, note: `final panic ${state.panic}` },
    { label: "Listening", points: listenPts, max: 3, note: talkOvers ? `talked over the caller ${talkOvers}x` : "let them finish" },
  ];
  if (s.agency) {
    breakdown.push({
      label: "Handoff (bonus)",
      points: handoffPts,
      max: 10,
      note: state.transfer ? `${covered}/${critRevealed.length} key facts briefed to ${AGENCY_NAME[state.transfer.to]}` : "no transfer",
    });
  }
  const score = Math.min(100, breakdown.reduce((a, b) => a + b.points, 0));
  return { score, rank: rankFor(score), breakdown, timeToAddressSec: tAddr, finalPanic: state.panic };
}

export async function coachNotes(state: CallState, score: number) {
  const s = scenarioOf(state);
  const transcript = state.history
    .map((h) => `${h.role === "user" ? "DISPATCHER" : "CALLER"}: ${h.content}`)
    .join("\n");
  const missed = s.facts.filter((f) => f.critical && !state.revealed.includes(f.id)).map((f) => f.label);
  const missedInst = s.instructions.filter((i) => !state.given.includes(i.id)).map((i) => i.label);
  try {
    return await jsonChat<{ summary: string; tip: string }>(
      [
        {
          role: "system",
          content:
            'You are a warm but exacting 911 dispatch training supervisor. Return JSON {"summary": string, "tip": string}. summary: 2 sentences on what the trainee did well and the biggest gap, referencing specific moments. tip: ONE concrete, actionable sentence (max 20 words) for next time.',
        },
        {
          role: "user",
          content: `Scenario: ${s.incident} (${s.caller.name}). Score ${score}/100. Missed key facts: ${missed.join(", ") || "none"}. Instructions not given: ${missedInst.join(", ") || "none"}. Talked over the caller ${state.talkOvers ?? 0}x. Loud/rushed voice turns: ${(state.loudTurns ?? 0) + (state.fastTurns ?? 0)}. Caller hung up on them: ${state.hungUp ? "yes" : "no"}. Transfer: ${state.transfer ? `${state.transfer.to}, ${state.transfer.covered.length} key facts briefed` : "none"}.\n\nTranscript:\n${transcript}`,
        },
      ],
      { model: process.env.GROQ_CALLER_MODEL || "qwen/qwen3.8-27b", maxTokens: 220 },
    );
  } catch {
    return {
      summary: missed.length ? `You missed: ${missed.join(", ")}.` : "Solid call: you got every key fact.",
      tip: "Lead with the address, confirm it back, then work through the caller's priorities one at a time.",
    };
  }
}
