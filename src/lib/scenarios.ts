// Scenario "bibles". The ENGINE owns these facts; the LLM only ever sees the
// facts the caller has been asked for, so it can't make up an address or leak
// a hazard early.

export type FactField = "address" | "incident" | "patient" | "hazard" | "detail";

export type Fact = {
  id: string;
  field: FactField;
  /** Short label for the dispatch board, e.g. "Address". */
  label: string;
  /** Ground truth the caller says when asked. */
  value: string;
  /** What kind of dispatcher question unlocks it (used by the analyser). */
  askCue: string;
  /** Caller is too panicked to answer clearly above this level. */
  maxPanic?: number;
  /** Caller says this unprompted in the first turn. */
  volunteered?: boolean;
  /** Required for full marks. */
  critical?: boolean;
};

export type Instruction = {
  id: string;
  label: string;
  /** What the dispatcher must tell the caller to do. */
  cue: string;
  /** How the caller reacts when given it. */
  reaction: string;
};

export type TimedEvent = {
  id: string;
  atSec: number;
  /** Something that happens on the caller's end; injected into the next reply. */
  inject: string;
  panicDelta: number;
};

export type Voice = {
  /** ConversationRelay TTS provider + voice (verify in the Twilio console voice list). */
  provider: "ElevenLabs" | "Google" | "Amazon";
  voice: string;
  /** Voice for <Say> in trial-friendly gather mode. */
  polly: string;
};

export type Scenario = {
  id: string;
  title: string;
  incident: string;
  caller: { name: string; age: number; persona: string; opening: string; voice: Voice };
  /** Index of the building on the 3D city board (0..63). */
  building: number;
  initialPanic: number;
  facts: Fact[];
  instructions: Instruction[];
  events: TimedEvent[];
  /** Line the caller says when help arrives (call wraps up). */
  closing: string;
};

export const SCENARIOS: Scenario[] = [
  {
    id: "frank",
    title: "Not Breathing",
    incident: "Cardiac arrest",
    building: 27,
    initialPanic: 85,
    caller: {
      name: "Frank Delgado",
      age: 58,
      persona:
        "Frank, 58, a retired bus mechanic. His wife Rosa (61) just collapsed on the kitchen floor. He loves her deeply, is terrified, breathes hard, and repeats himself when scared. He calms down when the dispatcher is steady and gives him clear jobs to do.",
      opening: "Please, please, my wife, she just fell, she's not, she's not breathing!",
      voice: { provider: "ElevenLabs", voice: "nPczCjzI2devNBz1zQrb", polly: "Polly.Matthew-Neural" },
    },
    facts: [
      { id: "f_incident", field: "incident", label: "Incident", value: "Rosa collapsed on the kitchen floor and isn't breathing right", askCue: "what happened / what's the emergency", volunteered: true, critical: true },
      { id: "f_address", field: "address", label: "Address", value: "412 Alder Street, apartment 3B", askCue: "address / location / where are you", maxPanic: 80, critical: true },
      { id: "f_cross", field: "address", label: "Cross street", value: "near Alder and 5th, by the laundromat", askCue: "cross street / nearby landmark", maxPanic: 85 },
      { id: "f_conscious", field: "patient", label: "Conscious?", value: "she won't wake up, she doesn't answer when I shake her", askCue: "is she awake / conscious / responding", critical: true },
      { id: "f_breathing", field: "patient", label: "Breathing?", value: "she's making weird gasping sounds, like snoring, but not really breathing", askCue: "is she breathing / chest moving", critical: true },
      { id: "f_age", field: "patient", label: "Patient age", value: "she's 61", askCue: "how old is she / age" },
      { id: "f_history", field: "detail", label: "History", value: "she has a heart condition, she takes pills for it", askCue: "medical history / medications / conditions" },
      { id: "f_door", field: "hazard", label: "Access", value: "the front door is locked, and there's a buzzer downstairs", askCue: "is the door unlocked / can responders get in / access", critical: true },
    ],
    instructions: [
      { id: "i_floor", label: "Flat on her back", cue: "tell him to put her flat on her back on the floor", reaction: "Frank rolls Rosa onto her back, grunting, says he did it." },
      { id: "i_cpr", label: "Chest compressions", cue: "tell him to push hard and fast in the center of the chest / start CPR / compressions", reaction: "Frank starts compressions and counts out loud, breathless: one, two, three, four..." },
      { id: "i_door", label: "Unlock the door", cue: "tell him to unlock the door or have someone let responders in", reaction: "Frank says his neighbor is going to go unlock it." },
    ],
    events: [
      { id: "e_blue", atSec: 65, inject: "Rosa's lips are turning blue. Frank notices and panics more.", panicDelta: 15 },
      { id: "e_neighbor", atSec: 150, inject: "A neighbor, Mrs. Okafor, knocks and comes in to help.", panicDelta: -5 },
    ],
    closing: "I hear them, I hear the sirens, they're here! Thank you, thank you so much.",
  },
  {
    id: "harold",
    title: "Smoke in the Kitchen",
    incident: "Structure fire",
    building: 9,
    initialPanic: 45,
    caller: {
      name: "Harold Pruitt",
      age: 81,
      persona:
        "Harold, 81, a retired history teacher who lives alone with his cat, Biscuit. He's polite, slow and a bit confused. He wanders off topic into stories, and he DOES NOT remember his house number. If asked, he can describe what he sees out the window. He underestimates danger ('it's just a little smoke').",
      opening: "Hello? Yes, good evening, I'm sorry to bother you, there's, ah, rather a lot of smoke coming from my stove.",
      voice: { provider: "ElevenLabs", voice: "pqHfZKP75CvOlQylNhV4", polly: "Polly.Gregory-Neural" },
    },
    facts: [
      { id: "h_incident", field: "incident", label: "Incident", value: "a pan of oil on the stove caught fire and there's thick smoke", askCue: "what happened / what's on fire", volunteered: true, critical: true },
      { id: "h_address_fail", field: "detail", label: "Address (direct)", value: "Oh dear, the number... I know it, I've lived here forty years. It's on Maple, I think. Maple something.", askCue: "what's your address (direct question)" },
      { id: "h_address", field: "address", label: "Address", value: "the big blue church with the clock is right across the street, and my mailbox says 88", askCue: "what can you see out the window / landmarks / look at the mailbox or a letter", critical: true },
      { id: "h_flames", field: "incident", label: "Flames?", value: "yes, there are flames coming up the wall behind the stove now", askCue: "are there flames / how big / is it spreading", critical: true },
      { id: "h_alone", field: "patient", label: "Anyone else?", value: "just me and my cat Biscuit", askCue: "is anyone else inside / are you alone" },
      { id: "h_oxygen", field: "hazard", label: "Oxygen tank", value: "I have an oxygen tank for my lungs, it's in the living room", askCue: "any hazards / oxygen / gas / chemicals / medical equipment", critical: true },
    ],
    instructions: [
      { id: "i_leave", label: "Get out now", cue: "tell him to leave the house immediately / get outside", reaction: "Harold hesitates about his cat, then shuffles toward the front door." },
      { id: "i_nowater", label: "No water on grease", cue: "tell him NOT to throw water on it / don't try to fight it", reaction: "Harold puts down the glass of water he was holding." },
      { id: "i_cat", label: "Don't go back", cue: "tell him not to go back inside for anything, including the cat", reaction: "Harold reluctantly agrees not to go back for Biscuit." },
    ],
    events: [
      { id: "e_alarm", atSec: 45, inject: "The smoke alarm starts shrieking. Harold coughs.", panicDelta: 15 },
      { id: "e_cat", atSec: 110, inject: "Biscuit the cat runs out the front door ahead of Harold. He's relieved.", panicDelta: -10 },
    ],
    closing: "Oh, there's the fire engine, my goodness, it's enormous. Thank you, young person.",
  },
  {
    id: "jess",
    title: "Highway 9",
    incident: "Vehicle collision",
    building: 50,
    initialPanic: 70,
    caller: {
      name: "Jess Romero",
      age: 24,
      persona:
        "Jess, 24, a nursing student driving home from a night shift. She just watched a pickup truck spin out and hit the guardrail. She's shaky and loud because of traffic noise, and she talks fast. At first she gives the WRONG mile marker (40) and corrects it to 46 only if asked to confirm or to check a sign. She doesn't mention the fuel smell unless asked about hazards.",
      opening: "Hi, yes, there's been a crash, a truck just flipped, oh my god, on the highway!",
      voice: { provider: "ElevenLabs", voice: "EXAVITQu4vr4xnAQ5fpe", polly: "Polly.Joanna-Neural" },
    },
    facts: [
      { id: "j_incident", field: "incident", label: "Incident", value: "a pickup truck spun out and hit the guardrail, it's on its side", askCue: "what happened", volunteered: true, critical: true },
      { id: "j_address", field: "address", label: "Location", value: "Highway 9 northbound, mile marker 40... wait, no, I see the sign, it's 46", askCue: "where are you / location / mile marker / confirm / check a sign", maxPanic: 85, critical: true },
      { id: "j_injured", field: "patient", label: "Injured", value: "the driver is stuck, he's awake and yelling, there's blood on his face", askCue: "anyone hurt / injuries / is the driver okay / conscious", critical: true },
      { id: "j_count", field: "patient", label: "How many", value: "just the driver, I think, nobody else in the truck", askCue: "how many people / passengers" },
      { id: "j_fuel", field: "hazard", label: "Fuel leak", value: "I smell gas, there's something dripping under the truck", askCue: "hazards / fire / smoke / smell / leaking / dangerous", critical: true },
      { id: "j_safe", field: "detail", label: "Caller safety", value: "I'm on the shoulder with my hazards on, about fifty feet back", askCue: "are you safe / where are you parked" },
    ],
    instructions: [
      { id: "i_back", label: "Stay back", cue: "tell her to stay back from the truck because of the fuel / don't approach", reaction: "Jess steps back toward her car." },
      { id: "i_nomove", label: "Don't move him", cue: "tell her not to move the driver / don't pull him out", reaction: "Jess says okay, she won't touch him, even though she wants to help." },
      { id: "i_safe", label: "Stay off the road", cue: "tell her to stay off the roadway / stay safe from traffic", reaction: "Jess says she's staying behind the guardrail." },
    ],
    events: [
      { id: "e_smoke", atSec: 60, inject: "Thin smoke starts coming from the truck's engine.", panicDelta: 15 },
      { id: "e_trooper", atSec: 140, inject: "Another driver stops and puts out road flares behind them.", panicDelta: -10 },
    ],
    closing: "Okay, there's lights, I see the ambulance and a fire truck! They're here.",
  },
];

export function getScenario(id: string): Scenario {
  const s = SCENARIOS.find((s) => s.id === id);
  if (!s) throw new Error(`Unknown scenario ${id}`);
  return s;
}

export function randomScenarioId(): string {
  return SCENARIOS[Math.floor(Math.random() * SCENARIOS.length)].id;
}

export function shuffledScenarioIds(): string[] {
  const ids = SCENARIOS.map((s) => s.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids;
}

/** Public, safe-to-send view of a scenario (no fact values). */
export function publicScenario(s: Scenario) {
  return {
    id: s.id,
    title: s.title,
    incident: s.incident,
    building: s.building,
    caller: { name: s.caller.name, age: s.caller.age },
    facts: s.facts.map((f) => ({ id: f.id, field: f.field, label: f.label, critical: !!f.critical })),
    instructions: s.instructions.map((i) => ({ id: i.id, label: i.label })),
  };
}
export type PublicScenario = ReturnType<typeof publicScenario>;
