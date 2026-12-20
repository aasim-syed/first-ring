# Contributing

1. `pnpm install && cp .env.example .env.local` and fill in the keys.
2. `pnpm chat` lets you practise a call by typing, which costs no Twilio minutes. `pnpm sim` runs a scripted call.
3. Before opening a PR: `pnpm test && pnpm lint && pnpm typecheck`.

**Adding a scenario:** add an entry to `SCENARIOS` in `src/lib/scenarios.ts`. Give it ground-truth `facts` (with `askCue`, and `maxPanic` if a panicked caller can't say it), `instructions`, timed `events`, a `closing` line and a `building` index (0 to 63). The engine owns the truth and the LLM only acts, so never put facts in the persona text. `tests/engine.test.ts` checks the basic integrity of every scenario.

**Safety rule:** every change must keep the training disclaimer and the real-emergency drop-out intact.
