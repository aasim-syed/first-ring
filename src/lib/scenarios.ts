// Scenario "bibles". The ENGINE owns these facts; the LLM only ever sees the
// facts the caller has been asked for, so it can't make up an address or leak
// a hazard early.

export type Agency = "ems" | "fire" | "police";
export const AGENCY_NAME: Record<Agency, string> = { ems: "EMS dispatch", fire: "Fire dispatch", police: "Police dispatch" };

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
  /** An unreliable witness: the wrong detail said first. Asking again (e.g. reading it back to confirm) makes them correct themselves to `value`. */
  wrongFirst?: string;
  /** Keypad scenarios only: which key the caller presses for this fact (yes = 1, no = 2). Default yes. */
  answer?: "yes" | "no";
  /** Keypad scenarios only: digits to send instead, e.g. a house number. */
  digits?: string;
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
  /** "dtmf": the caller cannot speak and answers on a keypad that is read aloud by TTS (1 yes, 2 no, 3 can't answer). */
  mode?: "voice" | "dtmf";
  /** The agency this call should be handed to (the dispatcher may transfer and give a handoff summary for bonus points). */
  agency?: Agency;
  /** Keep out of random picks (inbound calls, shifts, daily) so judges and first-timers get a normal call. */
  optIn?: boolean;
  /** Spoken to the trainee before the line connects; overrides the default intro. */
  intro?: string;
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
    agency: "ems",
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
      { id: "i_floor", label: "Flat on her back", cue: "tell him to put her flat on her back on the floor", reaction: "Frank says he got her flat on her back." },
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
    agency: "fire",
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
    agency: "ems",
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
      voice: { provider: "Google", voice: "en-US-Journey-O", polly: "Polly.Joanna-Neural" },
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
  {
    id: "maya",
    agency: "police",
    title: "Under the Bed",
    incident: "Home break-in (child hiding)",
    building: 14,
    initialPanic: 80,
    caller: {
      name: "Maya Brooks",
      age: 9,
      persona:
        "Maya, 9, home alone upstairs while her mom is at work. She heard glass break downstairs and is hiding in her bedroom closet under her coats, whispering. She answers in very short whispered phrases, never more than a few words, and goes silent if the dispatcher is loud or asks several things at once. She is brave but terrified, and she knows her address because her mom made her learn it.",
      opening: "Someone's in my house... I'm whispering... please be quiet...",
      voice: { provider: "Google", voice: "en-US-Journey-O", polly: "Polly.Ivy-Neural" },
    },
    facts: [
      { id: "m_incident", field: "incident", label: "Incident", value: "somebody broke the back window downstairs and is walking around in the house", askCue: "what happened / what's the emergency", volunteered: true, critical: true },
      { id: "m_address", field: "address", label: "Address", value: "27 Willow Court, the yellow house with the swing", askCue: "address / where do you live / location", maxPanic: 90, critical: true },
      { id: "m_where", field: "patient", label: "Hiding spot", value: "I'm in my closet upstairs, in my room, under my coats", askCue: "where are you hiding / which room", critical: true },
      { id: "m_alone", field: "patient", label: "Anyone home?", value: "just me, mom's at work, and our dog Pickle is downstairs", askCue: "is anyone else home / are you alone / parents" },
      { id: "m_see", field: "hazard", label: "Intruder", value: "I can't see him, I hear footsteps and a man's voice downstairs", askCue: "can you see them / how many people / are they armed / what do you hear", critical: true },
      { id: "m_lock", field: "detail", label: "Door locked?", value: "my bedroom door has a lock and I locked it", askCue: "is your door locked / is there a lock" },
    ],
    instructions: [
      { id: "i_hide", label: "Stay hidden", cue: "tell her to stay hidden and not come out", reaction: "Maya whispers that she is not moving, she is staying under the coats." },
      { id: "i_quiet", label: "Stay quiet", cue: "tell her to stay quiet / whisper / keep the phone silent", reaction: "Maya goes very quiet and only whispers one word at a time." },
      { id: "i_line", label: "Stay on the line", cue: "tell her to keep the phone on and stay on the line with you", reaction: "Maya whispers that she will stay on the phone, please don't hang up." },
    ],
    events: [
      { id: "e_steps", atSec: 50, inject: "Footsteps are coming up the stairs. Maya freezes and can barely whisper.", panicDelta: 15 },
      { id: "e_police", atSec: 120, inject: "She hears a loud voice downstairs shouting 'police' and a dog barking.", panicDelta: -10 },
    ],
    closing: "I hear a policeman... he said my name... he says it's okay now. I'm coming out.",
  },
  {
    id: "dana",
    agency: "police",
    title: "Wrong Number",
    incident: "Domestic violence (caller can't speak freely)",
    building: 36,
    initialPanic: 60,
    caller: {
      name: "Dana Whitfield",
      age: 33,
      persona:
        "Dana, 33, is calling 911 from her kitchen while her partner Greg is in the next room. She cannot speak freely, so she pretends she is ordering a pizza. She answers open questions with cover talk about pizza toppings and only gives real information when the dispatcher asks calm yes/no questions. She keeps her voice flat and cheerful, and goes quiet if she thinks Greg is listening.",
      opening: "Hi, yes, I'd like to order a large pepperoni pizza for delivery, please.",
      voice: { provider: "Google", voice: "en-US-Journey-O", polly: "Polly.Joanna-Neural" },
    },
    facts: [
      { id: "d_incident", field: "incident", label: "Incident", value: "I can't really talk, my partner is here and I need help", askCue: "is this an emergency / do you need police / are you able to talk freely (a yes/no question)", critical: true },
      { id: "d_address", field: "address", label: "Address", value: "1150 Birch Avenue, apartment 2", askCue: "address / where should we send it / delivery address", maxPanic: 75, critical: true },
      { id: "d_threat", field: "patient", label: "Is she hurt?", value: "yes... he hit me earlier, he's been drinking", askCue: "has he hurt you / is he violent / are you injured", critical: true },
      { id: "d_weapon", field: "hazard", label: "Weapons", value: "yes... there's a gun in the bedroom closet", askCue: "weapons / gun / knife / anything dangerous in the home", critical: true },
      { id: "d_kids", field: "patient", label: "Children", value: "two kids, they're asleep in the back room", askCue: "are there children / anyone else in the home" },
      { id: "d_where", field: "detail", label: "Where is he?", value: "he's in the living room, I'm in the kitchen", askCue: "where is he right now / where are you" },
    ],
    instructions: [
      { id: "i_yesno", label: "Yes/no questions", cue: "tell her to answer only yes or no, or that you understand she can't talk freely", reaction: "Dana says 'yes, that sounds fine' in her cheerful pizza-order voice." },
      { id: "i_stay", label: "Stay on the line", cue: "tell her to stay on the line without hanging up", reaction: "Dana says 'okay, I'll hold' brightly, as if waiting on the pizza order." },
      { id: "i_safe", label: "Safest place", cue: "tell her to move to a safer spot or leave only if it is safe", reaction: "Dana says she will 'check the oven' and quietly moves toward the back door." },
    ],
    events: [
      { id: "e_greg", atSec: 55, inject: "Her partner calls out from the other room asking who she's talking to. She answers him brightly, covering, then whispers.", panicDelta: 15 },
      { id: "e_sirens", atSec: 130, inject: "She hears distant sirens and lets out a shaky breath.", panicDelta: -10 },
    ],
    closing: "Oh... I think that's the delivery now. Thank you. Thank you so much.",
  },
  {
    id: "tariq",
    agency: "ems",
    title: "Face Drooping",
    incident: "Possible stroke",
    building: 58,
    initialPanic: 60,
    caller: {
      name: "Tariq Haddad",
      age: 34,
      persona:
        "Tariq, 34, a software tester. His mother-in-law, Mrs. Haddad (68), was eating lunch at his table when her face started drooping and her words slurred. He is anxious and asks lots of questions, and he wants to be helpful, so he is about to give her a glass of water or an aspirin unless the dispatcher says otherwise. He's talkative and a bit disorganized.",
      opening: "Hi, hello, something's wrong with my mother-in-law, her face is, it's drooping and she's talking funny!",
      voice: { provider: "ElevenLabs", voice: "nPczCjzI2devNBz1zQrb", polly: "Polly.Matthew-Neural" },
    },
    facts: [
      { id: "t_incident", field: "incident", label: "Incident", value: "my mother-in-law's face is drooping and she's talking funny", askCue: "what happened / what's the emergency", volunteered: true, critical: true },
      { id: "t_address", field: "address", label: "Address", value: "905 Cedar Lane, the house with the green garage door", wrongFirst: "909 Cedar Lane, the house with the green garage door", askCue: "address / where are you / location / read the address back to confirm it", maxPanic: 80, critical: true },
      { id: "t_fast", field: "patient", label: "Face / arm / speech", value: "the right side of her face is sagging, her right arm hangs down when she tries to lift it, and her words are slurred", askCue: "face / arm / speech / can she smile / can she lift both arms / how is she talking", critical: true },
      { id: "t_onset", field: "patient", label: "When it started", value: "about twenty minutes ago, around twelve-forty, while we were eating lunch", askCue: "when did it start / when was she last normal", critical: true },
      { id: "t_aware", field: "patient", label: "Awake?", value: "she's awake and sitting at the table, she understands me but can't answer well", askCue: "is she awake / conscious / responding" },
      { id: "t_meds", field: "detail", label: "Medications", value: "she takes blood thinners and blood pressure pills", askCue: "medications / medical history / blood thinners" },
      { id: "t_dog", field: "hazard", label: "Dog in the house", value: "our dog Bruno is in the house and he barks at strangers", askCue: "any hazards / pets / dogs / animals / access for responders", critical: true },
    ],
    instructions: [
      { id: "i_nofood", label: "Nothing to eat or drink", cue: "tell him NOT to give her food, water or any pills", reaction: "Tariq puts the glass of water back on the counter." },
      { id: "i_still", label: "Keep her seated, calm", cue: "tell him to keep her sitting or lying comfortably and keep her calm", reaction: "Tariq tells her gently to stay seated and holds her hand." },
      { id: "i_dog", label: "Secure the dog, open the door", cue: "tell him to put the dog away and unlock the front door for responders", reaction: "Tariq says he'll put Bruno in the yard and unlock the door." },
    ],
    events: [
      { id: "e_worse", atSec: 70, inject: "Her speech gets worse, she is drooling a little, and Tariq panics.", panicDelta: 15 },
      { id: "e_wife", atSec: 140, inject: "His wife Samira pulls into the driveway and runs inside.", panicDelta: -8 },
    ],
    closing: "I see the ambulance, they're coming up the driveway! Thank you, thank you.",
  },
  {
    id: "noor",
    agency: "ems",
    title: "Silent Line",
    incident: "Anaphylaxis (caller cannot speak)",
    mode: "dtmf",
    optIn: true,
    intro:
      "First Ring training simulation. In this call the caller cannot speak. Her keypad answers are read out to you: yes, no, or I can't answer. Watch the dispatch board for captions. Ask one yes or no question at a time. Answer the call.",
    building: 21,
    initialPanic: 75,
    caller: {
      name: "Noor Rahman",
      age: 27,
      persona:
        "Noor, 27, alone in her apartment. She ate dinner with peanut sauce and her throat is swelling shut; she can only wheeze, so she cannot speak and answers ONLY by pressing phone keys. She understands everything the dispatcher says.",
      opening: "(Silence on the line, then a keypad answer read aloud.)",
      voice: { provider: "Google", voice: "en-US-Journey-O", polly: "Polly.Joanna-Neural" },
    },
    facts: [
      { id: "n_incident", field: "incident", label: "Emergency?", value: "YES, it's a medical emergency, she can't speak", askCue: "is this an emergency / do you need an ambulance / can you talk", volunteered: true, critical: true, answer: "yes" },
      { id: "n_address", field: "address", label: "Address", value: "House number 2417 (street comes up as Linden Avenue from her phone's location)", askCue: "address / type your house number on the keypad / where are you", maxPanic: 90, critical: true, digits: "2417" },
      { id: "n_breath", field: "patient", label: "Trouble breathing?", value: "NO, she is barely breathing, wheezing", askCue: "can you breathe / is it hard to breathe / throat tight", critical: true, answer: "no" },
      { id: "n_allergy", field: "patient", label: "Allergic reaction?", value: "YES, she ate peanuts and her lips and face are swelling", askCue: "allergic reaction / did you eat something / swelling / hives", critical: true, answer: "yes" },
      { id: "n_epi", field: "hazard", label: "Epinephrine pen", value: "YES, an epinephrine pen is in her purse on the kitchen counter", askCue: "do you have an epinephrine pen / EpiPen / auto-injector / allergy medicine", critical: true, answer: "yes" },
      { id: "n_door", field: "hazard", label: "Door locked?", value: "YES, the front door is locked and she is too weak to get up", askCue: "is the door locked / can responders get in / access", critical: true, answer: "yes" },
      { id: "n_alone", field: "detail", label: "Alone?", value: "YES, she is alone in the apartment", askCue: "are you alone / anyone with you", answer: "yes" },
    ],
    instructions: [
      { id: "i_epi", label: "Use the pen", cue: "tell her to use the epinephrine auto-injector in her outer thigh now", reaction: "YES, she has the pen and is injecting it into her thigh." },
      { id: "i_door", label: "Unlock the door", cue: "tell her to unlock the door if she can, or open it for responders", reaction: "YES, she is crawling toward the door to unlock it." },
      { id: "i_sit", label: "Sit up, stay on the line", cue: "tell her to sit upright and stay on the line", reaction: "YES, she is sitting up against the wall and staying on the line." },
    ],
    events: [
      { id: "e_worse", atSec: 55, inject: "Her breathing gets worse; she presses 3 over and over.", panicDelta: 15 },
      { id: "e_knock", atSec: 130, inject: "Someone knocks on the front door and calls her name.", panicDelta: -10 },
    ],
    closing: "Responders are at her door. She is safe and relieved.",
  },
];

export function getScenario(id: string): Scenario {
  const s = SCENARIOS.find((s) => s.id === id);
  if (!s) throw new Error(`Unknown scenario ${id}`);
  return s;
}

/** Scenarios that can come up unannounced (random picks, shifts, the daily). Opt-in ones are excluded. */
export const POOL = SCENARIOS.filter((s) => !s.optIn);

export function randomScenarioId(): string {
  return POOL[Math.floor(Math.random() * POOL.length)].id;
}

export function shuffledScenarioIds(): string[] {
  const ids = POOL.map((s) => s.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids;
}

/** Anything with a scenario id and (optionally) the saved call state, e.g. a DB row. */
export type ScenarioSource = { scenario_id: string; state?: { custom?: Scenario } | null; custom?: Scenario | null };

/** A call's scenario: trainer-made callers travel inside the call state, built-in ones are looked up. */
export function scenarioOf(src: { scenarioId: string; custom?: Scenario }): Scenario {
  return src.custom ?? getScenario(src.scenarioId);
}

/** Same, for a DB row (list queries select `state->'custom' AS custom`). */
export function scenarioOfRow(row: ScenarioSource): Scenario {
  return row.state?.custom ?? row.custom ?? getScenario(row.scenario_id);
}

/** Public, safe-to-send view of a scenario (no fact values). */
export function publicScenario(s: Scenario) {
  return {
    id: s.id,
    title: s.title,
    incident: s.incident,
    mode: s.mode ?? "voice",
    building: s.building,
    caller: { name: s.caller.name, age: s.caller.age },
    facts: s.facts.map((f) => ({ id: f.id, field: f.field, label: f.label, critical: !!f.critical })),
    instructions: s.instructions.map((i) => ({ id: i.id, label: i.label })),
  };
}
export type PublicScenario = ReturnType<typeof publicScenario>;
