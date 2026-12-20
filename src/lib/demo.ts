// A scripted replay of a Frank call so the dispatch board can be shown without
// a backend (for the landing page, the video, and judges).
import type { CallView } from "./call-view";
import type { PublicScenario } from "./scenarios";

// NOTE: this file ships to the browser (the live board plays the demo client-side), so it must
// NOT import scenarios.ts, which holds every caller's ground-truth answers. This is a static
// snapshot of Frank's public view and the few fact values the demo reveals;
// tests/engine.test.ts fails if it drifts from scenarios.ts.
export const FRANK_PUBLIC: PublicScenario = {
  "id": "frank",
  "title": "Not Breathing",
  "incident": "Cardiac arrest",
  "mode": "voice",
  "building": 27,
  "caller": {
    "name": "Frank Delgado",
    "age": 58
  },
  "facts": [
    {
      "id": "f_incident",
      "field": "incident",
      "label": "Incident",
      "critical": true
    },
    {
      "id": "f_address",
      "field": "address",
      "label": "Address",
      "critical": true
    },
    {
      "id": "f_cross",
      "field": "address",
      "label": "Cross street",
      "critical": false
    },
    {
      "id": "f_conscious",
      "field": "patient",
      "label": "Conscious?",
      "critical": true
    },
    {
      "id": "f_breathing",
      "field": "patient",
      "label": "Breathing?",
      "critical": true
    },
    {
      "id": "f_age",
      "field": "patient",
      "label": "Patient age",
      "critical": false
    },
    {
      "id": "f_history",
      "field": "detail",
      "label": "History",
      "critical": false
    },
    {
      "id": "f_door",
      "field": "hazard",
      "label": "Access",
      "critical": true
    }
  ],
  "instructions": [
    {
      "id": "i_floor",
      "label": "Flat on her back"
    },
    {
      "id": "i_cpr",
      "label": "Chest compressions"
    },
    {
      "id": "i_door",
      "label": "Unlock the door"
    }
  ]
};
export const FRANK_VALUES: Record<string, string> = {
  "f_incident": "Rosa collapsed on the kitchen floor and isn't breathing right",
  "f_address": "412 Alder Street, apartment 3B",
  "f_conscious": "she won't wake up, she doesn't answer when I shake her",
  "f_breathing": "she's making weird gasping sounds, like snoring, but not really breathing",
  "f_door": "the front door is locked, and there's a buzzer downstairs",
  "f_history": "she has a heart condition, she takes pills for it"
};
const FRANK_INITIAL_PANIC = 85;

type Beat = {
  at: number;
  d?: string; // dispatcher
  c?: string; // caller
  panic: number;
  reveal?: string[];
  give?: string[];
};

const BEATS: Beat[] = [
  { at: 1, d: "911, what's the address of your emergency?", panic: 85 },
  { at: 4, c: "Please, please, my wife, she just fell, she's not, she's not breathing!", panic: 88, reveal: ["f_incident"] },
  { at: 9, d: "I'm going to help you. Tell me the address where you are.", panic: 80 },
  { at: 13, c: "Four-twelve Alder Street, apartment three B, please hurry!", panic: 78, reveal: ["f_address"] },
  { at: 18, d: "412 Alder, apartment 3B. Help is on the way. Is she awake at all?", panic: 70 },
  { at: 22, c: "No, she won't wake up, she doesn't answer when I shake her.", panic: 72, reveal: ["f_conscious"] },
  { at: 27, d: "Is her chest moving? Is she breathing normally?", panic: 66 },
  { at: 31, c: "She's making these gasping sounds, like snoring, but not really breathing...", panic: 70, reveal: ["f_breathing"] },
  { at: 37, d: "Okay, you're doing great. Get her flat on her back on the floor.", panic: 58, give: ["i_floor"] },
  { at: 41, c: "Okay, okay... she's on her back. I did it.", panic: 54 },
  { at: 46, d: "Put your hands in the center of her chest. Push hard and fast. Count with me.", panic: 46, give: ["i_cpr"] },
  { at: 50, c: "One, two, three, four... one, two, three, four...", panic: 44 },
  { at: 62, d: "Keep going. Is the front door unlocked so the paramedics can get in?", panic: 40 },
  { at: 66, c: "Her lips, her lips are turning blue! The door's locked, there's a buzzer downstairs!", panic: 58, reveal: ["f_door"] },
  { at: 72, d: "Stay with her and keep pushing. Is anyone there who can unlock the door?", panic: 50, give: ["i_door"] },
  { at: 77, c: "My neighbor's here, she's going down to open it. One, two, three, four...", panic: 42 },
  { at: 85, d: "Does she have any heart problems?", panic: 38 },
  { at: 89, c: "Yes, she has a heart condition, she takes pills for it.", panic: 38, reveal: ["f_history"] },
  { at: 96, d: "You're doing exactly right, Frank. They're almost there. Don't stop.", panic: 28 },
  { at: 101, c: "I hear them, I hear the sirens, they're here! Thank you, thank you so much.", panic: 22 },
];

const DEBRIEF = {
  score: 88,
  rank: "Senior Dispatcher",
  timeToAddressSec: 13,
  finalPanic: 22,
  breakdown: [
    { label: "Location", points: 30, max: 30, note: "found in 13s" },
    { label: "Incident", points: 15, max: 15, note: "1/1 key facts" },
    { label: "Patient / people", points: 15, max: 15, note: "2/2 key facts" },
    { label: "Hazards", points: 15, max: 15, note: "asked" },
    { label: "Instructions", points: 15, max: 15, note: "3/3 given" },
    { label: "Caller control", points: 8, max: 10, note: "final panic 22" },
  ],
  summary:
    "You confirmed the address back within 13 seconds and moved straight into CPR coaching, which brought Frank's panic down sharply. The door question came late: access should be sorted before compressions get tiring.",
  tip: "Ask about access (locked doors, gate codes) right after confirming the address.",
};

export const DEMO_DURATION = 110;

export function demoView(t: number): CallView {
  const beats = BEATS.filter((b) => b.at <= t);
  const revealed: CallView["revealed"] = [];
  const given: string[] = [];
  beats.forEach((b) => {
    b.reveal?.forEach((id) => revealed.push({ id, value: FRANK_VALUES[id], at: b.at }));
    b.give?.forEach((id) => given.push(id));
  });
  const ended = t >= DEMO_DURATION;
  return {
    id: "demo",
    status: ended ? "ended" : beats.length ? "live" : "ringing",
    shiftId: null,
    scenario: FRANK_PUBLIC,
    elapsed: Math.min(t, 104),
    panic: beats.at(-1)?.panic ?? FRANK_INITIAL_PANIC,
    panicSeries: [{ t: 0, panic: FRANK_INITIAL_PANIC }, ...beats.filter((b) => b.d).map((b) => ({ t: b.at, panic: b.panic }))],
    revealed,
    given,
    turns: beats.map((b, i) => ({
      id: i,
      speaker: b.d ? "dispatcher" : "caller",
      text: (b.d ?? b.c)!,
      panic: b.panic,
      latency: b.c ? 640 + ((i * 97) % 300) : null,
    })),
    debrief: ended ? DEBRIEF : null,
  };
}
