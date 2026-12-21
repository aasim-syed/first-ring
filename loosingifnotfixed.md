# loosingifnotfixed.md — what makes First Ring lose, and how to fix it

Written Dec 21, 2026. Deadline: **Jan 25, 2027, 5pm PT** (Jan 26 6:30am IST). Winners Feb 19.
Rule for this file: every item is either **DONE**, **YOU** (only you can do it), or **CODE** (we can do it in the repo). Do the YOU items first. They are what usually loses hackathons.

> Source note: the Devpost page and rules returned 403 to automated fetch, so the judge list and the Track 2 text below come from search results, not from me reading the page. Open <https://twilio.devpost.com/> and <https://twilio.devpost.com/rules> yourself and check the "Judges" and "Judging Criteria" sections against this file. The rules say the panel may change.

---

## 0. Repo state right now (checked today)

- `main` = `origin/main` = f20e847. Tests: **66/66 pass**. Typecheck clean. Lint clean.
- **`origin/claude/elegant-wright-h8jfkw` is NOT merged to main** (2 commits: Groq per-model 4s timeout, shift limit 3 → 10, `docs/failure-checklist.md`, home page simplified, README test count). Production likely does not have the Groq-hang fix. **CODE: merge it** (or cherry-pick) and redeploy.
- README on main still says "26 tests" while 66 run. A judge who runs `pnpm test` sees a mismatch. Fixed on that branch (it says 68; verify the real number after merge).
- Migration `pnpm db:migrate` (calls.player_id, custom_scenarios) must run against the live Neon DB **before** the deploy that needs it. Not confirmed as run. **YOU/CODE: confirm.**
- `.env.example` on main does not mention `SHIFT_LIMIT` / `GROQ_TIMEOUT_MS` (added on the branch).

---

## 1. Who judges and what they score

### Judges (from Devpost listing via search; verify)
Mostly Twilio staff:
- Michael Carpenter, Senior Director, Product, Voice
- Nathaniel Okenwa, Senior Manager, Developer Evangelism
- Developer Evangelists: Anni Chen, Rishab Kumar, Anthony Dellavecchia, Kaelyn Chresfield
- Also listed: Lenore Files, Paul Kamp, Philip Borden, Andy O'Dower, Rikki Singh, Vanessa Thompson

What that implies (inference, not fact):
- They are product and developer-relations people for Voice. They care that you used **ConversationRelay well** (interruptions, latency, turn-taking) and that you would make a **good story for other developers**.
- They watch many entries. They decide mostly from the **video + the first minute of Devpost + one test**. The rules also reportedly allow peer review or AI-assisted analysis, and one aggregator says judges may not call the agent at all. So the **video and text must prove everything on their own**.
- A judge from Voice product will notice a bad call experience (dead air, wrong voice, latency) within 10 seconds.

### Criteria (five, from Devpost)
1. **Technological Implementation**: quality use of Twilio (ConversationRelay / Agent Connect / Media Streams / SIP), interruption handling, latency, non-trivial code, AI model.
2. **Design**: natural call, turn-taking, graceful errors.
3. **Potential Impact**: real audience, demo proves it.
4. **Innovation**
5. **Presentation**: live call in the first 10-15 s of a <3 min public YouTube video.

Track 2 brief: bring a persona/character to life over a real-time call, paired with an AI backend.

### Rivals in the same track (found today)
- **Scam Gym** (dljoseph): AI scam caller + voice coach + SMS scorecard, Claude, Cloudflare Durable Objects, country-localized, consent/retention rules, signature checks. Direct competitor for "training via a phone call".
- **Off by One** (0xshalah): 5-call serialized voice fiction with memory, judge dashboard with latency/relay status, "real vs simulated" table, latency targets (p50 ~850 ms, p95 1.5 s), failover TTS, usage-trigger anti-fraud, simulation mode.
- Expect more training/coaching voice NPCs. Our edge is the **panic model + deterministic engine + 911 domain**. Our risk is looking like "another roleplay bot" if the video does not show the panic reacting.

---

## 2. Disqualification gates (any miss = zero)

| # | Item | Status |
|---|------|--------|
| 1 | Public YouTube demo video, **<3:00**, live call in first 10-15 s, link in Devpost AND README | **YOU**: Devpost doc still says "_(YouTube link ...)_" placeholder. 4 mp4s exist in `assets/` but no uploaded link anywhere |
| 2 | Devpost submission actually **Submitted**, not draft | **YOU** |
| 3 | Public repo with OSS license visible (MIT, LICENSE present) | DONE |
| 4 | Working agent + judge-callable number/link | DONE on paper; **YOU** re-test (section 3) |
| 5 | Built in the window (first commit Dec 13, after Dec 1) | DONE, stated in README. Don't claim otherwise |
| 6 | Text description, built-with, testing instructions, architecture diagram | Drafted in `docs/devpost-submission.md` (dated Dec 13, **stale**, see section 5) |
| 7 | No secrets in repo | DONE (`.env*` ignored); re-scan before submit: `git log -p | grep -i "sk_\|AC[0-9a-f]\{32\}\|gsk_\|postgres://"` |

---

## 3. Reliability on judging day (the #1 way voice projects lose)

Judges call once. If the first call is dead air, you lose, whatever the code quality.

- **YOU**: Twilio account must be **upgraded (non-trial)** through Feb 19. Run `pnpm balance`. A trial account only calls verified numbers and plays a trial message, so a judge's call would fail.
- **YOU**: Vercel plan covers WebSocket + ~4.5 min function duration. Check the live relay holds a full call.
- **YOU**: Groq free-tier limits. A burst of judges can hit 429s. Add a second provider key (OpenAI-compatible endpoint) as the last fallback, or upgrade Groq. Fallback across 3 models on one provider does not help if the key is rate-limited.
- **YOU**: place **3 phone + 3 browser calls** on the final deployed URL. Write down first-reply time (target <1.5 s) and any glitch. Do it on mobile data and from a different country/network if possible.
- **YOU**: carrier spam labeling: call from a clean phone; if the number shows "Spam Likely", judges may not answer or the call may be blocked. Check Twilio call log for unanswered calls.
- **YOU**: inbound from outside the US: judges may be in the US but check international dialing and Twilio geo-permissions (Voice → Geo permissions) for the countries you expect.
- **CODE**: ship the Groq timeout fix (branch above). A hung model call = silent line.
- **CODE**: global call cap and spend cap. A public number that anyone can call can burn the Twilio credit. Add a daily total-calls limit and a Twilio usage trigger (Off by One has this; it reads as mature).
- **CODE**: add a `/status` or `/health` page (Groq, Neon, Twilio, latency p50/p95 of last N calls). Judge-friendly proof of reliability; costs little.
- **CODE**: experimental flags (`AMBIENCE`, `TALK_OVER`, `VOICE_AWARE`, `AUTO_LANGUAGE`) must be **off unless tested on a live call**. README and Devpost currently advertise them. If a judge hits a broken experimental feature the claim hurts you. Either test each once on a real call, or remove the claim from Devpost text and video.
- **CODE**: no-credentials fallback. `/call/demo` replay exists. Make sure it works with the DB unreachable.

---

## 4. Criterion by criterion: where we lose points and the fix

### 4.1 Technological Implementation
Strengths: ConversationRelay, outbound shift calls, status callbacks, `<Connect action>`, DTMF, Voice JS SDK, Media Streams (experimental), deterministic engine, 66 tests, CI.
Weak points:
- **Latency is claimed but not proven in the video.** Show the on-screen median/p95 for a real call. Put a latency number in README (measured, not guessed).
- **Interruption handling must be shown.** In the video, interrupt the caller mid-sentence once and let the viewer hear/see it stop. This is named explicitly in the criterion.
- Experimental features untested live (see section 3) are a liability, not a strength.
- README "Stack" says model `qwen3.8-27b`. **Verify that this is a real model id on Groq today**; if it falls back every call, say what actually serves traffic.
- Agent Connect / SIP / Media Streams: say clearly which ones are real and working vs experimental. A "what is real vs simulated" table (Off by One has one) builds trust.
- **CODE**: Twilio webhook signature validation exists; mention it in the architecture write-up (judges from Twilio notice).

### 4.2 Design
- Graceful errors exist ("line is breaking up"). Demo it once in the video (kill the model on purpose, or show it in a clip) to prove it.
- Home page: merge the simplified version (branch). One phone number, one browser button, nothing else above the fold.
- Check accessibility and mobile on `/practice`: microphone permission denied path, Safari/iOS, Firefox. A judge on a phone browser who gets a blank mic prompt = bad score. **YOU/CODE**: test on iPhone Safari and Android Chrome.
- First 5 seconds of a call: disclaimer is spoken. Keep it **short** (<4 s). Long disclaimers kill the "natural call" feel and the first 10-15 s of the video.

### 4.3 Potential Impact
This is the criterion we most likely lose, because it needs **evidence**, not features.
- **YOU**: get **one real dispatcher / EMS trainer / ex-dispatcher** to try it and give a one-line quote. Reach out: local 911 center non-emergency line, r/911dispatchers, APCO/NENA communities, community-college EMT programs. Do not fake a quote. Even "a dispatcher trainee tried it and said X" beats any claim.
- Cite the real problem with real sources (dispatcher shortage, training time, Sim911). The Devpost text mentions Sim911; link the paper.
- Show the audience in the video: a trainee, a trainer, the team dashboard. Trainer dashboard + scenario creator are strong impact evidence but are buried; put 5 seconds of them in the video.
- Say who pays and how it would run (per-seat trainer license, free for volunteer fire/EMS). One sentence.
- Don't over-claim ("validated", "used by"). Judges check.

### 4.4 Innovation
- Our novel idea is **panic that reacts to how you speak, with the engine owning truth and the LLM only acting**. Lead with it everywhere (title line, first video line).
- Avoid the "it's a roleplay bot" read: show the engine fact reveal + panic curve + score in the debrief, in one shot.
- Too many features dilute it (daily, best calls, creator, keypad, badges, trainer, transfer, hang-up/call-back, text mode, language mode). **Pick 3 for the video**: panic reacting, interruption/barge-in, debrief score. Everything else = one line in the text.

### 4.5 Presentation
This is where hackathons are won. Checklist:
- **YOU**: the video starts with the **phone ringing and the AI caller's first words in the first 10 s**. No logo intro, no title card, no "Hi, I'm...".
- <3:00 hard. Aim for 2:30. Judges may stop at 3:00 sharp.
- Real audio, real call, real screen. A narrated mock (current `assets/first-ring-demo-*.mp4` are generated/narrated variants) reads as fake to experienced Voice people. Use a **real recorded call** with the dispatch board visible beside it.
- Show a **bad call and a good call** side by side: panic rises when you rush, falls when you're calm. This is the proof of the core idea.
- Captions on the video (judges watch muted). Clear audio of both sides.
- Last 10 s: phone number + browser URL on screen, repo URL.
- Thumbnail, 3-5 gallery images (we have 2 required + landing + board; add the debrief and trainer dashboard).
- Devpost title + tagline: lead with benefit ("Practice your worst 911 call before it's real"), not the tech.
- Public YouTube, not unlisted-private. Test the link in a logged-out window.

---

## 5. Post-hackathon analysis: what we typically do wrong (and the fix)

These are the repeated reasons our earlier entries probably lost. Treat each as a rule for the next 5 weeks.

1. **We build features, not a story.** Result: 20 features, none memorable. Fix: one sentence pitch, three demo beats, cut the rest from the video.
2. **We finish the video last (or never).** The video is 20-30% of the score by effect. Fix: **record a first real video this week**, re-record after changes. A mediocre uploaded video beats a perfect unfinished one.
3. **We test with ourselves, not strangers.** Judges fail in ways we don't. Fix: have 3 people who never saw it call the number cold and watch (screen-share) where they stumble. Fix what they stumble on.
4. **Production differs from local.** Features work in `pnpm dev`, break on Vercel/Twilio (WebSocket, env vars, migrations, trial restrictions). Fix: only trust a feature once it worked on the live URL from a real phone. Rerun after every deploy.
5. **Stale docs.** README "26 tests" vs 66, Devpost draft dated Dec 13 with 3 callers while the app has 8+, placeholders for the video link. Fix: section 7 sweep, last day before submit.
6. **Experimental features advertised as shipped.** Fix: flags off, claims removed, unless live-tested.
7. **Late submit.** Time zone confusion (Jan 25 5pm PT vs Jan 26 IST). Fix: personal deadline = **Jan 22**. Submit on Jan 22, then only polish (Devpost allows edits until the deadline).
8. **Free-tier surprises on judging day** (Groq 429, Twilio balance, Neon cold start). Fix: section 3. Keep Neon warm (a cron ping) so first call isn't slow.
9. **No outside validation / impact evidence** (4.3).
10. **Judges who don't call.** Assume many won't. The video + screenshots + `/call/demo` replay + architecture write-up must carry the full story alone.
11. **Not reading the rules fully.** Fix: reread <https://twilio.devpost.com/rules> now; check eligibility fields, the "AI-generated content" wording, the video and repo requirements, and the "additional info" questions in `docs/devpost-submission.md`.
12. **Ignoring the post-submit window.** Judging runs until Feb 19. Keep the number, balance, and Groq key healthy through then; don't push risky changes during judging. Freeze code after Jan 22 except hotfixes.

---

## 6. Prioritized plan (do in this order)

**This week (by Dec 28)**
1. YOU: upgrade Twilio from trial; run `pnpm balance`.
2. CODE: merge `claude/elegant-wright-h8jfkw`, run `pnpm db:migrate` on live Neon, redeploy, re-run tests.
3. YOU: place 3 phone + 3 browser calls on the live URL; log latency/glitches.
4. CODE: add second LLM provider fallback + global call/spend cap.
5. YOU: decide which experimental flags to test live; disable the rest and edit claims.

**By Jan 4**
6. YOU: record the real video (script in section 8), upload to YouTube, paste link into README + Devpost doc.
7. YOU: contact 3-5 real dispatcher/trainer people; get feedback + one quote.
8. CODE: `/status` page with measured latency; README latency table.

**By Jan 15**
9. YOU: cold-test with 3 strangers, fix top problems.
10. CODE: update Devpost doc (all current scenarios/features, correct test count, trimmed to the 3 beats).
11. YOU: mobile Safari/Chrome test of `/practice`.

**By Jan 22 (personal deadline)**
12. Full submission on Devpost, **Submit**, verify the public page logged out, test the number again.
13. Code freeze. Only fix breakages until Feb 19.

---

## 7. Final pre-submit sweep (tick every box)

- [ ] Twilio not trial; balance above `BALANCE_WARN`; number not spam-flagged
- [ ] Live URL: `/`, `/practice`, `/call/demo`, `/daily`, `/best`, `/trainer` all 200
- [ ] Call the number: first reply <1.5 s, barge-in works, disclaimer short, debrief appears
- [ ] Browser call works on desktop Chrome, iPhone Safari, Android Chrome
- [ ] YouTube video public, <3:00, call in first 10 s, captions, link tested logged-out
- [ ] README: video link, number, URL, correct test count, latency numbers, what-is-real table
- [ ] Devpost: title, tagline, description (3 beats), built-with, try-it links, testing instructions, architecture diagram, gallery images, tech-requirement answer, additional-info answers
- [ ] No secrets in repo/history; LICENSE visible; CI green
- [ ] Experimental features: off or live-tested; claims match
- [ ] "Best calls" public data reviewed for personal details
- [ ] Devpost status = **Submitted** (screenshot it)
- [ ] Judge number + browser link added in the field Devpost provides for testing access

---

## 8. Video script (2:30)

- 0:00-0:12 Phone rings on screen. Answer. Caller (Frank) in panic, real audio. Board visible.
- 0:12-0:40 Dispatcher rushes → panic curve climbs, caller falls apart. Subtitle: "Rush them and they fall apart."
- 0:40-1:15 Retry calm, one-at-a-time → panic drops, address comes out, hazard revealed. Interrupt the caller once to show barge-in.
- 1:15-1:40 Caller changes mid-call (timed event), model outage shown as "line breaking up" and recovery (graceful error).
- 1:40-2:05 Hang up → supervisor debrief with score breakdown and coaching.
- 2:05-2:25 Trainer view: team, scenario creator, weak-spot coaching (impact).
- 2:25-2:30 Number, browser URL, repo.
Voice-over: one sentence on "the engine owns the truth, the LLM owns the acting".

---

## 9. Things I could not verify (don't rely on them)
- The judge panel and prize amounts (search/aggregators only; Devpost blocked automated fetch).
- Whether judges will actually call the number.
- Whether the live deployment already has the Groq-timeout fix and the DB migration.
- That `qwen3.8-27b` is the model actually serving calls.
- Live behavior of `AMBIENCE`, `TALK_OVER`, `VOICE_AWARE`, `AUTO_LANGUAGE`.

---

## 10. Done since this file was written (Dec 21)
- Merged the reliability branch; migration run on live Neon; video link and cleaned story on Devpost.
- Webhook with a non-form body now returns 403 (was 500).
- Optional second LLM provider fallback (`FALLBACK_LLM_*`). **YOU: set these three env vars in Vercel** (any OpenAI-compatible provider) or the fallback does nothing.
- Spend guard `DAILY_CALL_CAP` (default 400/24 h) on inbound calls and shifts.
- `/judges` (90-second test guide mapped to the five criteria) and `/status` (measured median/p95 reply time, call counts).
- **YOU: add `https://first-ring-theta.vercel.app/judges` to the Devpost testing instructions** and quote the real p95 from `/status` after a few test calls.
