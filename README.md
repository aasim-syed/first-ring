# 📞 First Ring

**AI callers that train the people who answer 911.**

Start a shift and your real phone rings. On the line is an AI caller in crisis: a husband whose wife stopped breathing, a confused 81-year-old in a kitchen fire, a shaken driver at a highway crash. Their **panic reacts to *how* you speak**. Stay calm and they focus; rush them and they fall apart. A live 3D dispatch board fills in as you work the call, and an AI supervisor texts you a debrief when you hang up.

> Twilio Voice AI Hackathon · Track 2: Voice-First NPC
> ⚠️ Training simulation only. Not connected to any emergency service.

## See it in action

A live call: the caller's panic (64 here) reacts to how the dispatcher speaks, and the board fills in the location, incident and hazards as they come out.

![Live dispatch board during a call with Jess Romero](docs/screenshots/live-call.png)

When the call ends, an AI supervisor scores it against the scenario's ground truth.

![Supervisor debrief with score breakdown and coaching tip](docs/screenshots/supervisor-debrief.png)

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

### Local dev with ConversationRelay
Vercel's WebSocket upgrade only runs on Vercel. Locally, run `pnpm dev:relay` (port 8081), expose it and the app with a tunnel (e.g. `cloudflared tunnel --url http://localhost:8081`), and set `RELAY_WS_URL` + `PUBLIC_BASE_URL`.

## Safety
- Every call opens with a spoken training-simulation disclaimer.
- If a caller indicates a **real** emergency, the character drops immediately and tells them to hang up and dial their local emergency number.
- Rate limits: 3 shifts per phone per day, about 4.5-minute call cap.

## License
MIT
