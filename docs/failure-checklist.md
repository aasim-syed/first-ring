# Things that could make us lose: checklist

Legend: ✅ fixed/verified in code · 🔧 fixed in this pass · 👤 needs a human (can't be done from the repo)

## A. Disqualification gates (any miss = zero)
- [ ] 👤 Demo video uploaded (public, under the length limit, live call in the first 10-15 s) and the link is in Devpost + README
- [ ] 👤 Devpost submission actually submitted before the deadline (not a draft)
- [ ] 👤 Every required Twilio feature visible in the video and in "technology requirement" answer
- [x] ✅ Public repo, MIT license, no secrets committed (scanned; `.env*` ignored)
- [x] ✅ Built inside the hackathon window (first commit Dec 13, stated in README)
- [x] ✅ Architecture diagram + 2 screenshots in `docs/`

## B. Reliability during judging
- [x] ✅ Live site returns 200 on /, /practice, /call/demo, /best, /daily, /trainer (0.1-0.4 s)
- [x] ✅ Webhooks reject unsigned requests (403); signature skip is disabled in production
- [x] ✅ Real phone call from the Twilio number reaches a phone (confirmed by the team)
- [x] 🔧 Groq hang → dead air: each model attempt now has a 4 s first-byte timeout (`GROQ_TIMEOUT_MS`) and falls through to the next model; covered by tests
- [x] ✅ Groq 429/5xx → fallback across 3 models, then the spoken "line is breaking up" line
- [x] 🔧 Judges locked out by the 3-shifts/day limit → default now 10 (`SHIFT_LIMIT`)
- [ ] 👤 Twilio account is NOT trial during judging and balance is above `BALANCE_WARN` (`pnpm balance`)
- [ ] 👤 Vercel project is on a plan whose WebSocket/function duration covers a 4.5 min call
- [ ] 👤 Groq key not near its free-tier limit on judging days; consider a second provider key
- [ ] 👤 Place 3 phone + 3 browser calls on the live URL; note time to first reply (target < 1.5 s) and any drop
- [ ] 👤 Check Twilio call log for the call that went unanswered in the screenshot
- [ ] 👤 Verify the number is not flagged as spam in Truecaller / carrier apps

## C. Judge experience
- [x] ✅ Browser calling works without a phone (`/practice`); instructions in Devpost doc
- [x] ✅ Silent replay at `/call/demo` as a no-risk fallback
- [ ] 👤 Devpost testing instructions say: "if the phone doesn't ring (international/spam filter), use the browser link" (the home page now says this)
- [ ] 👤 Experimental flags (`AMBIENCE`, `TALK_OVER`, `VOICE_AWARE`, `AUTO_LANGUAGE`): enable only if tested on a live call; otherwise leave off and don't mention in the video
- [x] 🔧 Front page leads with the single core loop: header trimmed to demo, trainers and GitHub; daily, create and best calls moved to the footer; phone number is prominent with a browser fallback note

## D. Credibility
- [x] 🔧 README test count fixed (68 tests, CI runs tests + lint + typecheck)
- [ ] 👤 Get one real dispatcher/EMS trainer to try it; add a one-line quote (don't claim validation otherwise)
- [ ] 👤 Review the public "Best calls" data once for personal details
- [x] ✅ Safety: spoken disclaimer, real-emergency guard runs before any model call

## E. Verified in this pass
`pnpm test` 68/68 · `pnpm lint` clean · `pnpm typecheck` clean
