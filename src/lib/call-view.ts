import type { Debrief } from "./db";
import type { PublicScenario } from "./scenarios";

/** Shape returned by GET /api/calls/[id] and consumed by the dispatch board. */
export type CallView = {
  id: string;
  status: "ringing" | "live" | "ended";
  shiftId: string | null;
  scenario: PublicScenario;
  elapsed: number;
  panic: number;
  panicSeries: { t: number; panic: number }[];
  /** Tone of each dispatcher turn; tones[i] belongs to panicSeries[i + 1]. */
  tones?: ("calm" | "neutral" | "rushed" | "harsh" | "empathetic")[];
  difficulty?: "easy" | "normal" | "hard";
  revealed: { id: string; value: string; at: number }[];
  given: string[];
  turns: { id: number; speaker: "dispatcher" | "caller" | "system"; text: string; panic: number | null; latency: number | null }[];
  debrief: Debrief | null;
};
