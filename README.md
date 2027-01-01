# 📞 First Ring

**AI callers that train the people who answer 911.**

Your phone rings. On the line is an AI caller in crisis, and you are the dispatcher. Stay calm and they focus; rush them and they fall apart. Their **panic reacts to *how* you speak**. A live dispatch board fills in as you work the call, and an AI supervisor grades it when you hang up.

[![CI](https://github.com/aasim-syed/first-ring/actions/workflows/ci.yml/badge.svg)](https://github.com/aasim-syed/first-ring/actions/workflows/ci.yml) ![License: MIT](https://img.shields.io/badge/license-MIT-blue) ![Twilio ConversationRelay](https://img.shields.io/badge/Twilio-ConversationRelay-F22F46)

> Twilio Voice AI Hackathon · Track 2: Voice-First NPC
> ⚠️ Training simulation only. Not connected to any emergency service.

## Try it in 30 seconds
- 🎬 **Demo video (2:22):** <https://youtu.be/olmXHLmQMxo>. Two real calls to the live app on Twilio (plus real phone footage of the call coming in): a calm dispatcher takes the caller's panic from 85 to 0, a rushed one drives it to 100. The dispatcher voice in it is synthetic (TTS), labelled on screen.
- 📞 **Call +1 (656) 259-8412** and answer as the 911 dispatcher, or
- 🌐 **Take the call in your browser** (no phone, any country, no login): <https://first-ring-theta.vercel.app/practice>
- 🧑‍⚖️ **Judges:** a 90-second test guide that maps each criterion to where you can see it: <https://first-ring-theta.vercel.app/judges>
- Open with: *"911, what's the address of your emergency?"* Calm, one-at-a-time questions lower the caller's panic; rushing raises it.

**Built during the hackathon period.** The first commit is Dec 13, 2026 (after the Dec 1 start). The project starts from the stock Create Next App template; everything else (engine, scenarios, Twilio voice stack, dispatch board, debrief) was written for this submission. Third-party code is limited to the libraries in `package.json`.

## For judges: where to see each criterion
| Criterion | What to try | Where |
|---|---|---|
| Technological implementation | Talk over the caller and they stop. Watch the panic curve and measured reply times. | A live call, [`/status`](https://first-ring-theta.vercel.app/status), `src/app/api/relay`, [scoring test](docs/scoring-test.md) |
| Design | Stay silent for 10 seconds, or ask several things at once. The caller reacts in character. | [`/practice`](https://first-ring-theta.vercel.app/practice) |
| Potential impact | A team dashboard shows each trainee's weakest skill; trainers write scenarios in plain English. No dispatcher pilot yet. | [`/trainer`](https://first-ring-theta.vercel.app/trainer), [Why it matters](#why-it-matters) |
| Innovation | Rush the caller, then stay calm. Panic follows how you speak, and facts unlock only when you ask. | [`/practice`](https://first-ring-theta.vercel.app/practice) |
| Presentation | Video of calls to the live app, or a silent replay with no microphone. | [Video](https://youtu.be/olmXHLmQMxo), [`/call/demo`](https://first-ring-theta.vercel.app/call/demo) |

## The callers
| Caller | Situation | What makes it hard |
|---|---|---|
| Frank, 58 | Wife isn't breathing | Get the address, then coach CPR; the scene worsens mid-call |
| Harold, 81 | Kitchen fire | Can't remember his house number; find it through landmarks |
| Jess, 24 | Highway crash | Gives the wrong mile marker first; won't mention the fuel leak unless asked |
| Maya, 9 | Break-in, hiding in a closet | Whispers; goes silent if you're loud or ask several things at once |
| Dana | Domestic violence | Can only pretend to order a pizza; only calm yes/no questions get real answers |
| Tariq, 34 | Possible stroke | Gives a wrong house number and corrects it only when you read it back |

Easy, Normal or Hard changes how fast they panic and calm down. An opt-in seventh caller (Noor) answers on a keypad whose keys are read aloud.

## See it in action

A live call: the caller's panic (64 here) reacts to how the dispatcher speaks, and the board fills in the location, incident and hazards as they come out.

![Live dispatch board during a call with Jess Romero](docs/screenshots/live-call.png)

When the call ends, an AI supervisor scores it against the scenario's ground truth.

![Supervisor debrief with score breakdown and coaching tip](docs/screenshots/supervisor-debrief.png)

## Does a better call get a better score?
We wrote 18 scripted calls (6 callers, each handled well, partly and badly) and committed the expected score bands before the first run. **17 of 18 landed in band on the first pass, and 27 of 29 valid calls over two passes**; good always scored above partial, and partial above poor. These are typed scripts, not speech, and no dispatcher has validated the scores. Details and misses: [scoring test](docs/scoring-test.md).

## Why it matters
The cost of getting this wrong is measurable: in the 2025 [Pulse of 9-1-1 survey](https://carbyne.com/resources/press/third-annual-pulse-of-9-1-1-report-finds-burnout-cyber-vulnerabilities-and-outdated-technology-threaten-emergency-service-readiness/) (NENA and Carbyne, 1,379 responses), 22% of new hires failed to complete training. A [Portland City Auditor report](https://www.portland.gov/auditor/audit-services/news/2026/6/24/emergency-communications-has-dramatically-improved-911) (June 2026) found that about 46% of dispatcher trainees resigned or were terminated between July 2022 and December 2025, and that 18 months of training costs about $137,000 per trainee in wages and benefits. These figures describe the problem; they do not show that First Ring reduces it.

Dispatcher training leans on experienced staff role-playing callers. Sim911 (AAAI 2025, Nashville pilot: 26.55 hours across 4 training classes) found 9 of 10 respondents rated an LLM-simulated caller on par with or better than human-led training; a small, self-reported sample. First Ring adds a real phone call, panic that reacts to how you speak, and a scored debrief with a per-trainee trend. We have **not** piloted it with real dispatchers yet, so we make no claims about learning outcomes; a four-week one-class pilot plan is in `docs/devpost-submission.md`.

## How it works

![First Ring architecture](docs/architecture.png)

```
Phone ⇄ Twilio number ── TwiML <Connect><ConversationRelay> ──► wss://…/api/relay  (Vercel Function, WebSocket)
                                    STT · TTS · barge-in                    │
                                                                            ▼
                                       ┌────────── Scenario Engine (deterministic) ──────────┐
                                       │ ground-truth facts · reveal rules · panic model ·    │
                                       │ timed events · scoring                               │
                                       └──────┬──────────────────────────────┬────────────────┘
                                              ▼                              ▼
                              Groq qwen3.8-27b (analyse what the      Groq qwen3.8-27b (play the
                              dispatcher said: facts asked, tone)      caller, streamed token-by-token)
                                              │
                         Neon Postgres (calls, turns, state) ──► Live dispatch board (Next.js + shadcn + three.js)
                                              │
                         Twilio REST: outbound shift calls · SMS debrief (optional)
```

**The engine owns the truth, the LLM owns the acting.** The caller model only ever sees facts the dispatcher has actually asked for, so it can't make up an address or reveal a hazard early, and scoring is fair.

**Panic is a rule, not a vibe.** Each turn the tone is classified (calm −7, empathetic −10, neutral −2, rushed +7, harsh +14, scaled by difficulty). Talking over the caller costs Listening points (3 of the 100).

**Twilio features used:** ConversationRelay (real-time voice, barge-in), outbound calls (shift mode), status callbacks, `<Connect action>` hand-back, DTMF, a `<Gather>` speech fallback, the Voice JS SDK (browser calling), webhook signature validation, and an *optional* SMS debrief (`SEND_SMS=1`; off on trial accounts).

## What's in the app
- **Live dispatch board:** transcript, 3D city with the caller's pin, live panic curve, a facts-and-instructions checklist, and the measured median and p95 reply time.
- **AI supervisor debrief:** time to location, hazards asked, instructions given, caller control and listening, with coaching notes.
- **Call transfer:** hand the call to EMS, fire or police; the receiving unit asks for a handoff summary and the key facts you brief are scored as a bonus.
- **Hang-up and call-back:** a caller left at near-max panic for two turns hangs up and rings back once, angrier, remembering what you'd learned.
- **Silence handling** (`SILENCE_SEC`, default 9): go quiet and the caller asks "are you there?", gets more panicked, and hangs up after three nudges.
- **Text-only mode:** type instead of speaking; same engine and scoring.

### For trainers
- **Trainer dashboard** (`/trainer`): create a team code; trainees join with a nickname; a private link shows each trainee's scores, trend and weakest skill.
- **Scenario creator** (`/create`): describe a caller in plain English and the app drafts the whole scenario (facts, panic gates, timed events, scoring). `src/lib/creator.ts` validates every draft (ids, ranges, required address, no contact details), so the model can't break the engine. Trainees open a share link (`/practice?c=<id>`) and never see the answers.
- **Weak-spot coaching:** the practice page suggests the caller that trains your weakest skill.

### Reasons to come back
- **Daily challenge** (`/daily`): everyone gets the same caller at hard difficulty each UTC day, three attempts, nickname leaderboard.
- **Best calls** (`/best`): trainees can opt in to publish a finished browser call (no phone numbers) so others can replay it.
- **Streaks and badges:** an anonymous per-browser id (no phone number) tracks a UTC-day streak and 16 badges.

## Reliability
- **Latency is visible:** the dispatch board and `/status` show the measured median and p95 time to the caller's first words, per turn. In the demo calls recorded Dec 21 2026 the median was 350 to 625 ms and p95 530 to 1170 ms.
- **No dead air:** each model attempt has a first-byte timeout (`GROQ_TIMEOUT_MS`, default 4000) and falls through to the next model, including backup providers. If every model refuses, a scripted caller carries the call on.
- **Optional second LLM provider:** set `FALLBACK_LLM_URL`, `FALLBACK_LLM_KEY` and `FALLBACK_LLM_MODEL` (any OpenAI-compatible endpoint) and it is tried after all Groq models fail.
- **Spend guard:** past `DAILY_CALL_CAP` phone calls (default 400 per rolling 24 h; the live deployment is set to 60) the number politely declines. When the Twilio balance drops below `RESERVE_USD` (default $10), browser voice calls and outbound shifts pause so the remaining credit goes to people dialing in; typed calls keep working. Check the balance any time with `pnpm balance`.
- **Tested:** `pnpm test` runs 79 tests on the scoring, turn rules, difficulty levels, scenarios, replay, safety net, outage fallback and signatures. CI runs them with lint and typecheck.

## Safety
- Every call opens with a spoken training-simulation disclaimer.
- If a caller indicates a **real** emergency, the character drops immediately and tells them to hang up and dial their local emergency number. A hard-coded phrase check runs *before* any model call, so this works even when the LLM is down.
- Webhooks reject requests without a valid Twilio signature (403).
- Rate limits: 10 shifts per phone per day (`SHIFT_LIMIT`), about 4.5-minute call cap.

## Stack

| | |
|---|---|
| Voice | Twilio ConversationRelay (or `<Gather>` fallback on trial accounts) |
| LLM | Groq `qwen3.8-27b` (OpenAI-compatible), automatic model fallback |
| App + WebSockets | Next.js 16 on Vercel (Fluid Compute WebSockets) |
| DB | Neon Postgres |
| UI | shadcn/ui, Tailwind v4, react-three-fiber, motion |

## Run it

```bash
pnpm install
cp .env.example .env.local      # fill in keys (see comments inside)
pnpm db:migrate                 # create tables in Neon (safe to re-run)
pnpm check                      # verifies Groq, Neon, Twilio
pnpm dev                        # http://localhost:3000  (try /call/demo)
pnpm test                       # 79 tests
```

Run `pnpm db:migrate` **before** deploying a version that adds tables or columns.

### Deploy

```bash
vercel link
vercel env add ...              # same vars as .env.local, with PUBLIC_BASE_URL = your vercel URL
vercel --prod
```

Then in the Twilio console → Phone Numbers → your number → **A call comes in**: Webhook `https://<your-app>/api/voice` (HTTP POST).

### Voice modes
- `VOICE_MODE=relay`: ConversationRelay, real-time streaming and barge-in. Needs a non-trial account.
- `VOICE_MODE=gather`: works on a **free Twilio trial** (calls only to verified numbers). Higher latency.

### Local dev with ConversationRelay
Vercel's WebSocket upgrade only runs on Vercel. Locally, run `pnpm dev:relay` (port 8081), expose it and the app with a tunnel (e.g. `cloudflared tunnel --url http://localhost:8081`), and set `RELAY_WS_URL` + `PUBLIC_BASE_URL`.

### Experimental features (all off by default)
Try one live call before relying on any of these.
- **Auto language** (`AUTO_LANGUAGE=1`, ConversationRelay only): Deepgram `multi` speech-to-text tags each utterance; when the dispatcher switches to Spanish, French, Hindi or German, the caller switches TTS and replies in that language, including the safety line.
- **Ambience** (`AMBIENCE=1`): short clips (smoke alarm, siren, crackling fire, wind) via ConversationRelay `play`; regenerate with `node scripts/sfx.mjs`.
- **Talk-over** (`TALK_OVER=1`): a panicked caller cuts in when the dispatcher rambles, using partial transcripts.
- **Voice-aware panic** (`VOICE_AWARE=1`): Media Streams forks the dispatcher's audio to `/api/media`, which stores only loudness numbers; shouting or rushing raises panic.

## License
MIT
