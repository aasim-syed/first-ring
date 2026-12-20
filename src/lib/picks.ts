// Client-safe list of callers for the pickers. It deliberately does NOT import
// scenarios.ts, which holds the ground-truth facts and must stay server-side.
// tests/engine.test.ts checks this list stays in sync with SCENARIOS.
export const PICKS = [
  { id: "frank", label: "Frank · cardiac arrest" },
  { id: "harold", label: "Harold · kitchen fire" },
  { id: "jess", label: "Jess · highway crash" },
  { id: "maya", label: "Maya · child hiding from a break-in" },
  { id: "dana", label: "Dana · can't talk freely" },
  { id: "tariq", label: "Tariq · possible stroke" },
  { id: "noor", label: "Noor · can't speak, keypad only" },
] as const;

export const DIFFICULTY_PICKS = [
  { id: "easy", label: "Easy" },
  { id: "normal", label: "Normal" },
  { id: "hard", label: "Hard" },
] as const;
