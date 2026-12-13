# Devpost submission: copy/paste fields

> Draft as of Dec 13, 2026. Update the "Try it" section and video link before the final submission.

## Project name
First Ring

## Elevator pitch (tagline, 200 chars max)
AI callers in crisis ring you for training: their panic reacts to how you speak. A voice-first NPC simulator that trains the people who answer 911.

## Track
Track 2: The Voice-First NPC

---

## About the project (main description; Devpost supports Markdown)

### Inspiration
Emergency dispatch centers are chronically short-staffed, and training a new dispatcher means pulling experienced dispatchers off live phones to role-play panicked callers. Research systems like Sim911 found that most trainees rated LLM-simulated callers as good as or better than human role-play. But the phone is where the real job happens, so we wanted the training to happen on a real call too.

### What it does
**First Ring** turns AI characters into callers in crisis:
- **Frank, 58:** his wife collapsed and isn't breathing. You have to get the address and coach him through CPR.
- **Harold, 81:** smoke in his kitchen. He's polite, confused, and can't remember his house number, so you find it through landmarks.
- **Jess, 24:** a highway crash. She gives the wrong mile marker first and doesn't mention the fuel leak unless you ask.

Each caller has a **panic level (0–100) that reacts to *how* you speak**. Calm, clear, one-at-a-time questions bring it down; rushing or repeating yourself sends it up, and a hysterical caller stops answering usefully. Facts only come out when you ask the right way, and the scenario changes mid-call ("her lips are turning blue!").

While you talk, a **live dispatch board** fills in: transcript, a 3D city with the caller's location pin, a live *panic(t)* curve, and a checklist of key facts and instructions. When you hang up, an **AI supervisor grades the call** (time to location, hazards asked, instructions given, caller control) and writes coaching notes.

**Responsible by design:** every call opens with a training disclaimer, and if anyone signals a *real* emergency, the character drops immediately and tells them to hang up and dial their local emergency number.

### How we built it
- **Twilio Voice:** ConversationRelay for real-time speech-to-text, text-to-speech and barge-in; the Voice JS SDK so anyone can take a call from the browser; outbound calls for "shift mode"; status callbacks and `<Connect action>` to close out calls; a `<Gather>` speech fallback.
- **Scenario engine (the core idea):** *the engine owns the truth, the LLM owns the acting.* Each scenario is a "bible" of ground-truth facts with reveal conditions, a panic model and timed events. A fast LLM pass classifies what the dispatcher asked and their tone; deterministic rules decide which facts unlock and how panic moves; only then does the caller LLM generate a reply, and it only ever sees the facts it's allowed to say. This prevents made-up addresses and keeps scoring fair.
- **LLM:** Groq (`qwen3.8-27b`, ~150 ms per completion) with automatic fallback across models.
- **App:** Next.js 16 on Vercel (Fluid Compute WebSockets for ConversationRelay), Neon Postgres, shadcn/ui, react-three-fiber, with a 3Blue1Brown-inspired visual style.

### Challenges we ran into
- **Hallucinated addresses:** early on, a "panicked" caller would invent a plausible address. We fixed it by giving the model the *true* answer and telling it to only get the first syllables out ("Four... four twelve...") until the dispatcher calms them down.
- **Latency on a voice call:** we split the turn into a tiny classification call and a streamed generation, and tuned prompts for 1–2 sentence spoken replies.
- **Free-tier limits:** per-model token limits led us to add transparent model fallback, and trial-account voice restrictions led us to add browser calling.

### Accomplishments we're proud of
- Callers feel like people, not menus: they stumble, repeat themselves, and calm down when you're good at your job.
- The panic model makes *how you talk* a game mechanic.
- It's useful: the same loop could plug into real dispatcher training programs.

### What we learned
Reliable voice NPCs come from strict separation: deterministic state for facts and scoring, generative models only for performance.

### What's next
More scenarios (a child hiding during a break-in using keypad yes/no, a Spanish-speaking caller), trainer-authored scenarios in plain English, and a replay view that overlays the panic curve on the call audio.

---

## Built with (tags)
twilio, conversationrelay, twilio-voice-sdk, groq, nextjs, vercel, neon, postgresql, typescript, react, three.js, react-three-fiber, shadcn-ui, tailwindcss

## Try it out (links)
- Live app: https://first-ring-theta.vercel.app  (Take a call: /practice · Demo replay: /call/demo)
- Code: https://github.com/aasim-syed/first-ring
- Phone number for judges: _(add after the promo code upgrade)_

## Video
_(YouTube link, under 3 minutes, live call in the first 10–15 seconds)_
