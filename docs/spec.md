# FIRST RING: Spec

> **A training simulator for emergency dispatchers that rings your real phone.**
> Start a shift and your phone starts ringing. On the other end is an AI caller in crisis: a panicked husband whose wife stopped breathing, a kid whispering from a closet, a confused elderly man who doesn't know his own address. Each one is a full character with emotions that react to *how* you speak. Stay calm and they calm down; rush them and they fall apart. While you talk, a live dispatch screen fills in with the address, incident type and hazards. When you hang up, an AI supervisor grades the call.

- **Hackathon:** Twilio Voice AI Hackathon (Devpost)
- **Track:** 🎭 **Track 2: The Voice-First NPC** ($7,500 for 1st place)
- **Deadline:** Jan 25, 2027, 5:00 PM PT (**Jan 26, 6:30 AM IST**)
- **Our internal deadline:** **Jan 20, 2027**

---

## 0. How we picked this (research, Dec 13 2026)

We researched public entries already on GitHub before committing:

| Idea | Verdict | Why |
|---|---|---|
| Phone murder mystery (our first draft, "Cold Line") | ❌ **Dropped** | At least 5 near-identical Track 2 entries already exist: *DEAD LINE* (Claude, 3 suspects with separate voices, same design as ours), *Alibi Hotline*, *Alibi Line*, *Chain of Custody*, *Night Call* (Mafia). We would be one of a crowd. |
| Character in danger who needs your help | ❌ | *Mayday Capsule 79* already does this |
| Receptionist / dispatcher / booking agent (Track 1) | ❌ | The most crowded category (*RelayDispatch*, *DispatchPulse*, *Sapa*, freight hotlines...) |
| AI host on a conference call with friends | ❌ | Fresh idea, but too risky technically: ConversationRelay hears mixed conference audio and can't tell who is speaking. Not suitable when there's no plan B. |
| **Emergency dispatcher training with AI callers** | ✅ **CHOSEN** | Nobody in this hackathon is doing it. The phone is the natural medium, since dispatchers work on phones. It's a real, documented problem: the research system **Sim911**, deployed in Nashville, found **90% of trainees rated LLM-simulated callers as good as or better than human role-play**, and centers are short-staffed. The demo is gripping in the first 5 seconds. |

**Why it wins Track 2:** the brief asks for "a persona that comes to life over a live phone call and reacts to what the caller says." Our NPCs don't just react to *what* you say but to **how** you say it, and they have hidden facts you have to draw out of them. It's both an emotional character performance and a useful product. Most Track 2 entries are games; most Track 1 entries are utilities. We do both.

---

## 1. The player experience (the golden path)

**Who it's for:** dispatcher trainees, training coordinators at dispatch centers, and (for the demo) anyone curious whether they could handle that call.

1. **Start a shift** on the web page: enter your phone number and click **"Start Shift"** (or just call the public number for a single quick call).
2. **Your phone rings.** You answer: *"911, what's the address of your emergency?"*
3. **The caller is an AI character in crisis:**
   > *(fast, breathing hard)* "My husband, he just fell, he's not, he's not breathing, please, please hurry..."
4. **You have to get the essentials out of them:** address, what happened, whether the patient is conscious and breathing, any hazards (weapons, fire, dogs). The caller **only gives facts when you ask the right way**. Panicked callers ramble, give wrong cross-streets, or forget the apartment number.
5. **The caller's panic level (0–100) reacts to your tone.** Short, clear, calm questions lower it. Repeating yourself, rushing, or making them repeat themselves raises it. At high panic they stop answering usefully. Calm them and they focus.
6. **The scenario changes over time.** At about 60 seconds, *"He's turning blue!"* You have to switch to giving instructions: *"I'm going to tell you how to do chest compressions..."* The caller follows along and counts out loud with you.
7. **Live dispatch screen** (web page, updates in real time): transcript, a panic meter, extracted fields (📍 address with a map pin, 🚑 incident type, ⚠️ hazards), and a call timer.
8. **Hang up, and an AI supervisor debrief arrives** by **SMS** (score + 1 tip) and on the web (full breakdown): time to address, time to incident type, missed hazard questions, the panic level over the call, and what you did well.
9. **Shift mode:** **2 more calls arrive at random over the next few minutes**, each a different character and emergency. End-of-shift report card plus a rank. *That's the "want to call back" loop.*

### Responsible design (a talking point for the judges)
- Every call opens with a short chime and the words *"First Ring training simulation."*
- **Real-emergency guard:** if an inbound caller sounds like they're having a real emergency ("this is real", "I actually need help"), the character drops immediately: *"This is a training line, not an emergency service. Hang up and dial your local emergency number now."*
- PG-13 scenarios with no graphic content. No child deaths. Every scenario can end positively.
- General best practices only. We don't copy proprietary dispatch protocols such as MPDS.

---

## 2. The cast (v1: 5 caller NPCs)

| Caller | Emergency | Voice / style | Hidden challenge |
|---|---|---|---|
| **Frank Delgado**, 58 | Wife collapsed (cardiac arrest) → CPR instructions | Breathless, pleading | Panic spikes; you have to talk him through compressions |
| **Maya**, 9 | Hiding in a closet; a stranger is in the house | Whispering, scared | Has to stay quiet. You ask yes/no questions she can answer by tapping keys (**DTMF: 1 = yes, 2 = no**) |
| **Harold Pruitt**, 81 | Kitchen fire; mild confusion | Slow, polite, wanders off topic | Doesn't know his address. You find it through landmarks ("What can you see out the window?") |
| **Jess Romero**, 24 | Car crash on the highway, other driver trapped | Shaky, loud background | Gives the wrong mile marker at first; there's a hazard (leaking fuel) she won't mention unless asked |
| **Dale**, 40s | Neighbor dispute, possibly armed | Angry, defensive | De-escalation: confront him and he hangs up; build rapport and he gives up where the weapon is |

Each character has: a **persona prompt**, a **fact sheet** (ground truth), **conditions for revealing each fact**, a **panic curve**, **timed events** (e.g. "turning blue" at 60 s), and a **TTS voice** (5 clearly different voices).

---

## 3. Architecture

```
 Trainee's phone ◄──── PSTN ────► Twilio number (inbound) / Twilio REST (outbound shift calls)
                                         │
                       TwiML <Connect><ConversationRelay voice=<character> url=wss://…/ws …/>
                                         │ STT · TTS · turn-taking · barge-in · DTMF
                                         ▼  WebSocket (text frames)
┌──────────────────────────────────────────────────────────────────────────────────┐
│ FIRST RING server  (Node 22 + TypeScript, Fastify + ws)                            │
│                                                                                    │
│  /voice        inbound TwiML            /shift/start   schedule outbound calls     │
│  /ws           ConversationRelay socket /events (SSE)  live dispatch screen feed   │
│  /status       Twilio call-status hooks /debrief/:id   report page                 │
│                                                                                    │
│  ┌──────────────────────┐   ┌──────────────────────────┐   ┌────────────────────┐  │
│  │ Scenario Engine       │   │ Caller NPC (LLM)          │   │ Supervisor (LLM)   │  │
│  │ (deterministic)       │──►│ Claude Haiku 5.5, streamed│   │ post-call grading  │  │
│  │ • ground-truth facts  │◄──│ tools: reveal_fact,       │   │ rubric + narrative │  │
│  │ • reveal conditions   │   │  adjust_panic, end_call   │   └────────────────────┘  │
│  │ • panic model         │   └──────────────────────────┘                            │
│  │ • timed events        │   ┌──────────────────────────┐                            │
│  │ • field extraction ───┼──►│ Extractor (LLM, async)    │──► dispatch screen fields │
│  └──────────────────────┘   └──────────────────────────┘                            │
└───────┬──────────────────────────────┬──────────────────────────────┬──────────────┘
        ▼                              ▼                              ▼
   Anthropic API                Twilio REST API                SQLite (calls, turns,
   (streaming + tools)          (outbound calls, SMS)          scores, shifts)
                                                                      │
                                       Web dispatch screen ◄── SSE ───┘  (Leaflet map)
```

### Design rule: the **engine owns the truth**, the **LLM owns the acting**
- The caller LLM only sees facts it's allowed to reveal *right now*, plus its current panic level and a style guide for that panic level (calm → complete sentences; 80+ → fragments, repetition, crying). This prevents made-up addresses and keeps scoring fair.
- **Panic model:** after each trainee turn, a small fast classifier scores the trainee's utterance (clear / calm / empathetic / repeated / rushed) → `panic += delta`. This is deterministic and tunable, and it's shown live on the dispatch screen.
- **Timed events:** the engine adds events such as "patient turning blue" into the next caller turn at time T.
- **Extractor:** runs in parallel off the critical path. It reads the transcript and fills the dispatch screen fields, which the supervisor compares to the ground truth at the end.
- **Supervisor:** a deterministic rubric (time to address, time to incident type, hazard questions asked, correct instructions given, panic level at the end) + Claude Sonnet 5.5 writing 3 sentences of human coaching.

### Shift mode (outbound)
`/shift/start` → the engine picks 3 scenarios → `calls.create({ to, url: /voice?scenario=… })` at random 30–90 s gaps after each call ends (triggered by the status callback). This is also the **judges' testing path**.

### Latency budget (target under 1.2 s from end of speech to first audio)
Haiku 5.5 streamed to ConversationRelay text tokens · prompt caching on persona + scenario · replies of 1–2 sentences (panicked people speak in fragments anyway, which works in our favor) · extractor/classifier off the critical path · log every turn's latency from day 1.

---

## 4. Tech stack

| Layer | Choice |
|---|---|
| Voice | **Twilio ConversationRelay** (check **Agent Connect / TAC TypeScript SDK** in week 1; adopt it if it helps, since Twilio recommends it and the judges will notice) |
| Server | Node.js 22 + TypeScript, Fastify, `ws` |
| LLM | Anthropic Claude: **Haiku 5.5** (caller NPC, classifier, extractor), **Sonnet 5.5** (supervisor) |
| Live UI | Plain HTML + SSE + Leaflet/OpenStreetMap (no framework needed) |
| DB | SQLite (better-sqlite3) on a persistent volume |
| Hosting | Railway or Fly.io (an always-on container; needs WebSockets) |
| Number | **US Twilio number** (Voice + SMS). **Paid account required:** ConversationRelay doesn't work on trial accounts. Use the hackathon's Twilio credit code for registered participants. |
| Repo | Public GitHub, **MIT license** |

---

## 5. Data model

```ts
Scenario (JSON file) { id, title, caller{name, voice, persona, style_by_panic},
                       facts[{id, value, reveal_when, weight}], events[{at_s, inject}],
                       rubric{required_fields[], required_questions[], instructions?} }
Shift    { id, phone, scenario_ids[], status, started_at, total_score, rank }
Call     { id, call_sid, shift_id?, scenario_id, started_at, ended_at,
           panic_series[], extracted{address, incident, hazards[]}, score, debrief }
Turn     { call_id, speaker, text, panic_after, latency_ms, ts }
```

---

## 6. Scope

### P0: must ship
- [ ] Inbound call → caller NPC via ConversationRelay + Claude, streamed, low latency, barge-in
- [ ] Scenario engine: facts + reveal conditions + panic model + 1 timed event
- [ ] **3 polished scenarios** (Frank/CPR, Harold/fire, Jess/crash) with different voices
- [ ] Live dispatch screen: transcript, panic meter, extracted fields, map pin, timer
- [ ] Supervisor debrief: SMS + web page
- [ ] Shift mode with outbound calls (also the judges' trigger)
- [ ] Real-emergency guard + training disclaimer chime
- [ ] Spending caps: 6-minute max call, calls per number per day, Anthropic spend limit, Twilio usage triggers
- [ ] Deployed 24/7; README with architecture diagram; MIT license

### P1: should ship
- [ ] Maya scenario with **DTMF yes/no** (a standout demo moment)
- [ ] Dale de-escalation scenario
- [ ] Shift leaderboard ("Fastest address extraction this week")
- [ ] Trainer mode: a coordinator types a custom scenario in plain English and the LLM turns it into scenario JSON

### P2: only if everything above is polished
- [ ] Spanish-speaking caller scenario (a real dispatcher challenge; ConversationRelay supports multiple languages)
- [ ] Replay page: re-listen to the call with the panic curve overlaid

### Out of scope
Logins/accounts, mobile app, custom voices, CAD integrations with real dispatch centers.

---

## 7. Timeline

| Dates | Milestone | Done when… |
|---|---|---|
| **Dec 13–16** | Setup | Twilio paid account + hackathon credit, US number, Anthropic key, GitHub repo (MIT), **first call answered by a Claude caller through ngrok** |
| **Dec 17–21** | Voice loop | Streaming, barge-in, latency under 1.5 s measured; Frank feels real |
| **Dec 22–28** | Scenario engine | Facts/reveal conditions, panic model, timed events; 3 scenarios playable |
| **Dec 29–Jan 4** | Dispatch screen + supervisor | SSE live screen with map; rubric scoring; SMS + web debrief |
| **Jan 5–9** | Shift mode + deploy | Outbound calls, safety guard, caps, live on Railway/Fly |
| **Jan 10–14** | Polish + playtests | **10+ strangers play.** Tune panic deltas, voices, pacing. P1 features. |
| **Jan 15–18** | Video + docs | Record, edit (under 2:45), README, architecture image, Devpost text |
| **Jan 19–20** | **SUBMIT** | Submitted; 5 test calls on the live number |
| Jan 21–Feb 19 | Keep it alive | Server and number up through judging; check logs daily |

---

## 8. Demo video script (target 2:45)

| Time | Shot |
|---|---|
| **0:00–0:10** | Black screen. Phone rings. Answer. *"911, what's the address of your emergency?"* Frank, sobbing: *"She's not breathing, please—"* Split screen: the dispatch screen's panic meter at 92, red. |
| 0:10–0:15 | Title: **FIRST RING: AI callers for training the people who answer 911.** |
| 0:15–1:05 | The full call: calm questions → panic drops in real time → address pin drops on the map → "she's turning blue" → CPR coaching, Frank counting along |
| 1:05–1:25 | Hang up → SMS debrief arrives on the phone → web scorecard |
| 1:25–1:55 | Shift mode: phone rings again: Maya whispering, trainee says "press 1 for yes"; quick cut to Harold and his address problem |
| 1:55–2:20 | Why it matters: dispatch centers are short-staffed, and training needs veteran dispatchers to role-play callers. Sim911 research: 90% of trainees rated LLM callers as good as or better than human role-play. |
| 2:20–2:40 | Architecture in 20 seconds (ConversationRelay → engine → Claude, SSE screen, outbound + SMS) |
| 2:40–2:45 | "Pick up the phone: **+1 XXX-XXX-XXXX**." |

---

## 9. Submission checklist
- [ ] Public GitHub repo, MIT license visible at the top
- [ ] README: pitch, call number, architecture diagram, setup, environment variables, safety design
- [ ] YouTube video, public, **under 3:00**, live call within 10 s
- [ ] Devpost text: what it does / who it's for / every Twilio feature used (ConversationRelay, outbound calls, SMS, DTMF, status callbacks)
- [ ] Number + shift-trigger link + note: *"Say '911, what's your emergency?' and take it from there. Each call is about 2 minutes."*
- [ ] Server monitored until Feb 19, 2027

---

## 10. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Latency breaks the realism | Haiku + streaming + short replies + caching; side calls off the critical path; measure every turn |
| TTS sounds too calm for a panic scene | Test voices in week 1 (ElevenLabs voices via ConversationRelay are more expressive); write panic into the *text* (fragments, "please, please") so it comes through in any voice |
| The LLM makes up an address or facts | Engine-gated facts; scripted regression transcripts per scenario |
| Judges find the theme too dark | Every scenario ends hopefully; PG-13; safety guard shown in the video and README |
| A real person in crisis calls the public number | Real-emergency guard + disclaimer chime + local-emergency-number message; logged and reviewed |
| Trial account limits | Upgrade to paid and apply the hackathon credit **on day 1** |
| Costs spike | Max call length, per-number daily cap, spend alerts |
| Server down during judging | Host health checks + auto-restart + uptime monitor that pages us |

## 11. Week 1 verification list (check in the docs, don't assume)
- [ ] ConversationRelay message types (`setup`, `prompt`, `interrupt`, `dtmf`, `text`, `play`, `end`) and their fields
- [ ] Switching voice/character between calls (each call = one scenario, so this is simpler than handing off mid-call)
- [ ] TTS providers and voices: choose 5 distinct, expressive ones
- [ ] Agent Connect (TAC) TypeScript SDK: is it worth adopting?
- [ ] Whether `play` can loop background ambience (sirens, crackling fire); if not, skip it
- [ ] SMS from a US number to international judges (toll-free vs 10DLC registration)

---

## 12. Definition of done
A stranger with zero instructions starts a shift, takes all 3 calls, gets **visibly stressed and then visibly proud**, reads their debrief, and says *"again."*

---

## 13. Visualization prompt (cover image / thumbnail)

See `visualize-prompt.md`.
