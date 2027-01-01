# Devpost submission: copy/paste fields

## Project name
First Ring

## Elevator pitch (tagline, 200 chars max)
AI callers in crisis ring you for training: their panic reacts to how you speak. A voice-first NPC simulator that trains the people who answer 911.

## Track
Track 2: The Voice-First NPC

---

## About the project (main description; Devpost supports Markdown)

### Inspiration
Emergency dispatch centers are chronically short-staffed, and training a new dispatcher means pulling experienced dispatchers off live phones to role-play panicked callers. Sim911 (AAAI 2025) found 9 of 10 respondents rated an LLM-simulated caller on par with or better than human role-play. But the phone is where the real job happens, so we wanted the training to happen on a real call too.

### Why it matters, and how we'd measure it
The cost of getting this wrong is measurable: in the 2025 [Pulse of 9-1-1 survey](https://carbyne.com/resources/press/third-annual-pulse-of-9-1-1-report-finds-burnout-cyber-vulnerabilities-and-outdated-technology-threaten-emergency-service-readiness/) (NENA and Carbyne, 1,379 responses), 22% of new hires failed to complete training. A [Portland City Auditor report](https://www.portland.gov/auditor/audit-services/news/2026/6/24/emergency-communications-has-dramatically-improved-911) (June 2026) found that about 46% of dispatcher trainees resigned or were terminated between July 2022 and December 2025, and that 18 months of training costs about $137,000 per trainee in wages and benefits. These figures describe the problem; they do not show that First Ring reduces it.

**The gap:** dispatcher training leans on experienced staff role-playing callers, which is labor-intensive and time-consuming, and, as the Sim911 authors note, often neglects the needs of underserved communities.

**Evidence this approach works:** Sim911 (AAAI 2025), an LLM-powered text simulation piloted at Nashville's emergency communications department, was used for 26.55 hours across 4 training classes. 9 of 10 respondents (trainees, dispatchers and training officers) rated it on par with or better than human-led training. That is a small, self-reported sample. First Ring adds what it lacks: a real phone call, a caller whose panic reacts to your tone, and a scored debrief.

**What First Ring measures on every call:** time to location, hazards asked, instructions given, caller control and listening (including how often you talked over a panicked caller), the full panic curve, and reply latency. The trainer dashboard turns that into each trainee's score trend and weakest skill.

**Scale:** one scenario, written once in plain English by a trainer, can be practised by any number of trainees, at any hour, with no experienced dispatcher tied up as the role-player. Every practice call that doesn't need a human role-player gives that person their time back.

**What a pilot would test (targets, not results yet):** one training class, three calls a week for four weeks, comparing each trainee's first-week and last-week score, time to location and weakest-skill trend from the dashboard, plus trainer feedback. We have not run a pilot with real dispatchers yet, so we make no claims about learning outcomes.

### What it does
**First Ring** turns AI characters into callers in crisis. Six callers ring you as the 911 dispatcher:
- **Frank, 58:** his wife collapsed and isn't breathing. Get the address and coach him through CPR.
- **Harold, 81:** smoke in his kitchen. Polite, confused, can't remember his house number, so you find it through landmarks.
- **Jess, 24:** a highway crash. She gives the wrong mile marker first and doesn't mention the fuel leak unless you ask.
- **Maya, 9:** home alone, whispering from a bedroom closet during a break-in.
- **Dana:** can only pretend to order a pizza because her partner is in the next room.
- **Tariq:** his mother-in-law may be having a stroke; he gives a wrong house number first and corrects it only when you read it back.

Each caller has a **panic level (0-100) that reacts to *how* you speak**. Calm, clear, one-at-a-time questions bring it down; rushing, harshness or repeating yourself sends it up (talking over them also costs you Listening points), and a hysterical caller stops answering usefully. Facts only come out when you ask the right way, and the scenario changes mid-call ("her lips are turning blue!"). Pick Easy, Normal or Hard.

While you talk, a **live dispatch board** fills in: transcript, a 3D city with the caller's location pin, a live *panic(t)* curve, latency (median and p95), and a checklist of key facts and instructions. When you hang up, an **AI supervisor grades the call** (time to location, hazards asked, instructions given, caller control, listening) and writes coaching notes.

**For trainers and repeat practice:** a team dashboard (`/trainer`) shows each trainee's scores, trend and weakest skill; a scenario creator (`/create`) drafts a new caller from a plain-English description (validated so it can't break the engine); weak-spot coaching suggests the caller that trains your weakest skill; a daily challenge with a nickname leaderboard; streaks and badges; call transfer to EMS, fire or police with a scored handoff summary; callers who hang up and call back angrier if left at near-max panic; a text-only mode; and an opt-in keypad-only caller (Noor).

**Responsible by design:** every call opens with a training disclaimer, and if anyone signals a *real* emergency, the character drops immediately and tells them to hang up and dial their local emergency number. That check is hard-coded and runs before any model call.

### How we built it
- **Twilio Voice:** ConversationRelay for real-time speech-to-text, text-to-speech and barge-in; the Voice JS SDK so anyone can take a call from the browser; outbound calls for "shift mode"; status callbacks and `<Connect action>` to close out calls; a `<Gather>` speech fallback; optional SMS debrief.
- **Scenario engine (the core idea):** *the engine owns the truth, the LLM owns the acting.* Each scenario is a "bible" of ground-truth facts with reveal conditions, a panic model and timed events. A fast LLM pass classifies what the dispatcher asked and their tone; deterministic rules decide which facts unlock and how panic moves; only then does the caller LLM generate a reply, and it only ever sees the facts it's allowed to say. This prevents made-up addresses and keeps scoring fair.
- **Multilingual (optional, off by default):** with `AUTO_LANGUAGE=1`, Deepgram `multi` speech-to-text tags each utterance; when the dispatcher switches to Spanish, French, Hindi or German the caller switches voice and answers in that language, including the safety disclaimer.
- **Alive on the line:** the caller says "are you there?" and escalates if you go silent, and hangs up after three nudges. Trainees can opt in to share a finished call on a public Best calls page.
- **Reasons to call back:** a daily challenge (same hard caller for everyone, nickname leaderboard, three attempts) and a public Best calls page to replay and try to beat.
- **LLM:** Groq (`qwen3.8-27b`) with automatic fallback across models. Measured end-to-end reply time (caller's first words after the dispatcher stops) in the demo calls recorded Dec 21 2026: median 350 to 625 ms, p95 530 to 1170 ms. The live board and `/status` show the current numbers.
- **App:** Next.js 16 on Vercel (Fluid Compute WebSockets for ConversationRelay), Neon Postgres, shadcn/ui, react-three-fiber, with a 3Blue1Brown-inspired visual style.

### Challenges we ran into
- **Hallucinated addresses:** early on, a "panicked" caller would invent a plausible address. We fixed it by giving the model the *true* answer and telling it to only get the first syllables out ("Four... four twelve...") until the dispatcher calms them down.
- **Latency on a voice call:** we split the turn into a tiny classification call and a streamed generation, tuned prompts for 1-2 sentence spoken replies, and added a 4 second first-byte timeout per model so a hung model falls through to the next one instead of leaving dead air.
- **Free-tier limits:** per-model token limits led us to add transparent model fallback, and trial-account voice restrictions led us to add browser calling.

### Accomplishments we're proud of
- **A better call gets a better score.** 18 scripted calls with score bands committed before the first run: 17 of 18 landed in band on the first pass, and 27 of 29 valid calls over two passes. Good always beat partial, and partial beat poor. These are typed scripts, not speech, and no dispatcher has validated the scores ([details](https://github.com/aasim-syed/first-ring/blob/main/docs/scoring-test.md)).
- **It keeps pace with a phone call.** In the demo calls recorded Dec 21 2026, the median time to the caller's first words was 350 to 625 ms.
- **It stays on the line.** A failed model falls through to backups, then to a scripted caller. 79 automated tests, run in CI.
- Callers feel like people, not menus: they stumble, repeat themselves, and calm down when you're good at your job. *How you talk* is the game mechanic.

### What we learned
Reliable voice NPCs come from strict separation: deterministic state for facts and scoring, generative models only for performance.

### What's next
More scenarios, a Spanish-speaking caller as a first-class scenario, and trying it with a real dispatcher training program. The scenario creator and trainer dashboard are the first steps toward that.

---

## Built with (tags)
twilio, conversationrelay, twilio-voice-sdk, groq, nextjs, vercel, neon, postgresql, typescript, react, three.js, react-three-fiber, shadcn-ui, tailwindcss

## Try it out (links)
- Live app: https://first-ring-theta.vercel.app  (Take a call: /practice · Demo replay: /call/demo)
- Code: https://github.com/aasim-syed/first-ring
- Phone number for judges: +1 (656) 259-8412

## Video
https://youtu.be/olmXHLmQMxo  (2:22, live call from the first seconds; real phone footage of the call coming in; calm vs rushed dispatcher on the same caller; dispatcher voice is synthetic TTS, labelled on screen)

---

## Additional info page (for judges): prepared answers

| Field | Answer |
|---|---|
| Submitter country of residence | India |
| Age of majority / eligible jurisdiction | ✔ / ✔ (both true) |
| Track | Track 2: The Voice-First NPC |
| New or existed before Dec 1, 2026? | New: built during the submission period |
| Public code repository | https://github.com/aasim-syed/first-ring |
| Working demo URL | https://first-ring-theta.vercel.app |
| Submitter type | Individual |
| Org name | (leave blank) |
| Do you work for Twilio? | No |
| Architectural diagram | upload `docs/architecture.png` |
| Gallery screenshots | upload `docs/screenshots/live-call.png` and `docs/screenshots/supervisor-debrief.png` |

**Phone number / trigger for judges:**
```
Phone: +1 (656) 259-8412: call it and answer as the 911 dispatcher.
No phone / outside the US? Take the call in your browser: https://first-ring-theta.vercel.app/practice
(no login needed; allow the microphone; each call is about 2 minutes)
```

**Testing instructions:**
```
1. Open https://first-ring-theta.vercel.app/practice (or call the number above).
2. Pick a caller (or "Surprise me") and answer. If the phone doesn't ring (international or spam filter), use the browser link. After the training disclaimer, say:
   "911, what's the address of your emergency?"
3. Work the call: get the location, find out what happened, ask about hazards, give instructions.
   Calm, one-at-a-time questions lower the caller's panic; rushing raises it.
4. Watch the live dispatch board fill in; when you hang up, the AI supervisor debrief appears.
No credentials needed. A silent replay is at /call/demo.
```

**How the project meets the main technology requirement:**
```
- Twilio ConversationRelay: real-time voice for every AI caller (speech-to-text, text-to-speech per character voice, barge-in/interruptions, DTMF). Our server streams LLM tokens back over the ConversationRelay WebSocket.
- Twilio Voice JavaScript SDK + TwiML App: judges and trainees anywhere can take a call from the browser.
- Programmable Voice REST API: outbound calls for "shift mode" (your phone rings with the next emergency).
- TwiML <Connect action>, status callbacks: close out each call and trigger the AI supervisor debrief.
- Programmable Messaging (SMS): optional debrief text after each call (off while on a trial account; the debrief always appears on the web dashboard).
- TwiML <Gather input="speech"> fallback mode.
LLM: Groq (OpenAI-compatible). Hosting: Vercel. DB: Neon Postgres.
```

