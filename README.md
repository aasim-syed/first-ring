# 📞 First Ring

**AI callers that train the people who answer 911.**

Start a shift and your real phone rings. On the line is an AI caller in crisis: a husband whose wife stopped breathing, a confused 81-year-old in a kitchen fire, a shaken driver at a highway crash, a 9-year-old whispering from a closet during a break-in, a woman who can only pretend to order a pizza, a man whose mother-in-law may be having a stroke. Pick **Easy, Normal or Hard** to change how fast they panic and calm down. Their **panic reacts to *how* you speak**. Stay calm and they focus; rush them and they fall apart. A live 3D dispatch board fills in as you work the call, and an AI supervisor texts you a debrief when you hang up.

[![CI](https://github.com/aasim-syed/first-ring/actions/workflows/ci.yml/badge.svg)](https://github.com/aasim-syed/first-ring/actions/workflows/ci.yml) ![License: MIT](https://img.shields.io/badge/license-MIT-blue) ![Twilio ConversationRelay](https://img.shields.io/badge/Twilio-ConversationRelay-F22F46)

> Twilio Voice AI Hackathon · Track 2: Voice-First NPC
> ⚠️ Training simulation only. Not connected to any emergency service.

## Try it in 30 seconds
- 🎬 **Watch the 2:43 demo:** <https://youtu.be/ebQAQ-SuRcY>
- 📞 **Call +1 (656) 259-8412** and answer as the 911 dispatcher, or
- 🌐 **Take the call in your browser** (no phone, any country): <https://first-ring-theta.vercel.app/practice>
- Open with: *"911, what's the address of your emergency?"* Calm, one-at-a-time questions lower the caller's panic; rushing raises it.

**Built during the hackathon period.** The first commit is Dec 13, 2026 (after the Dec 1 start). The project starts from the stock Create Next App template; everything else (engine, scenarios, Twilio voice stack, dispatch board, debrief) was written for this submission. Third-party code is limited to the libraries in `package.json`.

## See it in action

A live call: the caller's panic (64 here) reacts to how the dispatcher speaks, and the board fills in the location, incident and hazards as they come out.

![Live dispatch board during a call with Jess Romero](docs/screenshots/live-call.png)

When the call ends, an AI supervisor scores it against the scenario's ground truth.

![Supervisor debrief with score breakdown and coaching tip](docs/screenshots/supervisor-debrief.png)

## Why it matters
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

**Twilio features used:** ConversationRelay (real-time voice), outbound calls (shift mode), status callbacks, `<Connect action>` hand-back, DTMF, a `<Gather>` speech fallback, the Voice JS SDK (browser calling) and an *optional* SMS debrief (`SEND_SMS=1`; off on trial accounts).

## Stack (all free tiers)

| | |
|---|---|
| Voice | Twilio ConversationRelay (or `<Gather>` fallback on trial accounts) |
| LLM | Groq `qwen3.8-27b` (OpenAI-compatible, very low latency), with automatic model fallback |
| App + WebSockets | Next.js 16 on Vercel (Fluid Compute WebSockets) |
| DB | Neon Postgres |
| UI | shadcn/ui, Tailwind v4, react-three-fiber, motion; 3Blue1Brown-inspired |

## Run it

```bash
pnpm install
cp .env.example .env.local      # fill in keys (see comments inside)
pnpm db:migrate                 # create tables in Neon
pnpm check                      # verifies Groq, Neon, Twilio
pnpm dev                        # http://localhost:3000  (try /call/demo)
```

### Deploy

```bash
vercel link
vercel env add ...              # same vars as .env.local, with PUBLIC_BASE_URL = your vercel URL
vercel --prod
```

Then in the Twilio console → Phone Numbers → your number → **A call comes in**: Webhook `https://<your-app>/api/voice` (HTTP POST).

### Voice modes
- `VOICE_MODE=gather`: works on a **free Twilio trial** (calls only to verified numbers). Higher latency.
- `VOICE_MODE=relay`: ConversationRelay, real-time streaming + barge-in. Needs a non-trial account (use the hackathon credit code).

### Auto language (optional)
Set `AUTO_LANGUAGE=1` (ConversationRelay only). Deepgram `multi` speech-to-text tags each utterance with its language; when the dispatcher switches to Spanish, French, Hindi or German, the caller switches TTS and replies in that language, including the safety line. Off by default; place one test call before relying on it.

### Making the call feel alive
- **Silence handling** (`SILENCE_SEC`, default 9): go quiet and the caller asks "are you there?", gets more panicked, and hangs up after three nudges.
- **Ambience** (`AMBIENCE=1`, experimental): short clips (smoke alarm, siren, crackling fire, wind) via ConversationRelay `play`; regenerate with `node scripts/sfx.mjs`.
- **Talk-over** (`TALK_OVER=1`, experimental): a panicked caller cuts in when the dispatcher rambles, using partial transcripts.
- **Best calls** (`/best`): trainees can opt in to publish a finished browser call (no phone numbers) so others can replay it. Run `pnpm db:migrate` once.

- **Daily challenge** (`/daily`): everyone gets the same caller at hard difficulty each UTC day, three attempts, nickname leaderboard of best scores. Run `pnpm db:migrate` once.

### Trainer tools, keypad callers, streaks

- **Scenario creator** (`/create`): a trainer describes a caller in plain English and the app drafts the whole scenario (facts, panic gates, timed events, scoring). `src/lib/creator.ts` validates every draft (ids, ranges, required address, no contact details), so the model can't break the engine. Trainees open a share link (`/practice?c=<id>`) and never see the answers.
- **Keypad caller** (Noor, opt-in): a caller who can't speak answers on a keypad whose keys are read aloud by TTS (1 yes, 2 no, 3 can't answer, or her house number digit by digit). The engine picks the keys deterministically, one answer per turn, and the board shows captions. Opt-in scenarios are never used for inbound calls, shifts or the daily.
- **Streaks and badges**: an anonymous per-browser id (no phone number) tracks a UTC-day streak and 16 badges, shown on the debrief and on `/practice`.

After pulling these features run `pnpm db:migrate` (adds `calls.player_id` and the `custom_scenarios` table) **before** deploying.

### More training features

- **Talk-over scoring**: interrupting a panicked caller mid-sentence is counted and costs "Listening" points (3 of the 100).
- **Unreliable witness**: a caller can give a wrong detail first (Tariq's house number) and only correct it when you read it back to confirm; the wrong one doesn't score.
- **Call transfer**: hand the call to EMS, fire or police; the receiving unit asks for a handoff summary and the key facts you brief are scored as a bonus.
- **Hang-up and call-back**: a caller left at near-max panic for two turns hangs up and rings back once, angrier, remembering what you'd learned.
- **Voice-aware panic** (experimental, `VOICE_AWARE=1`): Media Streams forks the dispatcher's audio to `/api/media`, which stores only loudness numbers; shouting or rushing raises panic. Untested on a live line, so try one call first.
- **Text-only mode**: type instead of speaking (no microphone), same engine and scoring.
- **Weak-spot coaching**: the practice page suggests the caller that trains your weakest skill.
- **Trainer dashboard** (`/trainer`): create a team code; trainees join with a nickname; a private link shows each trainee's scores, trend and weakest skill.

Check your Twilio balance any time with `pnpm balance` (exits 1 below `BALANCE_WARN`, default $5).

### Local dev with ConversationRelay
Vercel's WebSocket upgrade only runs on Vercel. Locally, run `pnpm dev:relay` (port 8081), expose it and the app with a tunnel (e.g. `cloudflared tunnel --url http://localhost:8081`), and set `RELAY_WS_URL` + `PUBLIC_BASE_URL`.

## Reliability
- **Latency is visible:** the dispatch board shows the live median and p95 time to the caller's first words, measured per turn.
- **No dead air:** if the model is down or rate-limited the caller says *"Sorry... the line is breaking up... can you say that again?"* and the call continues. Groq also falls back across models automatically.
- **Tested:** `pnpm test` runs 70 tests on the scoring, turn rules, difficulty levels, scenarios, replay, safety net, outage fallback and signatures. CI runs them with lint and typecheck.

- **Second LLM provider (optional):** set `FALLBACK_LLM_URL`, `FALLBACK_LLM_KEY` and `FALLBACK_LLM_MODEL` (any OpenAI-compatible endpoint) and it is tried after all Groq models fail, so a key-wide rate limit doesn't end the call.
- **Spend guard:** past `DAILY_CALL_CAP` (default 400 per rolling 24 h) the number politely declines instead of draining the Twilio balance.
- **Live numbers:** `/status` shows calls, graded calls and the measured median and p95 reply time from real turns. `/judges` is a 90-second test guide that maps each judging criterion to where it can be seen.

## Safety
- Every call opens with a spoken training-simulation disclaimer.
- If a caller indicates a **real** emergency, the character drops immediately and tells them to hang up and dial their local emergency number. A hard-coded phrase check runs *before* any model call, so this works even when the LLM is down.
- Rate limits: 10 shifts per phone per day (`SHIFT_LIMIT`), about 4.5-minute call cap.

## License
MIT
