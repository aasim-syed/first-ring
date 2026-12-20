// Pure helpers for the post-call replay: group the transcript into exchanges and
// line each one up with the panic curve and the tone the dispatcher used.
import type { CallView } from "./call-view";

export type Exchange = {
  dispatcher: string | null;
  caller: string | null;
  /** Seconds into the call (from the panic series), or null if unknown. */
  t: number | null;
  panic: number;
  tone: NonNullable<CallView["tones"]>[number] | null;
};

type Input = Pick<CallView, "turns" | "panicSeries" | "tones">;

/** One exchange = a dispatcher line plus the caller's reply. Exchange j <-> panicSeries[j + 1], tones[j]. */
export function buildReplay({ turns, panicSeries, tones }: Input): Exchange[] {
  const out: Exchange[] = [];
  for (const t of turns) {
    if (t.speaker === "system") continue;
    const last = out.at(-1);
    if (t.speaker === "dispatcher") {
      out.push({ dispatcher: t.text, caller: null, t: null, panic: t.panic ?? 0, tone: null });
    } else if (last && last.caller === null) {
      last.caller = t.text;
      last.panic = t.panic ?? last.panic;
    } else {
      out.push({ dispatcher: null, caller: t.text, t: null, panic: t.panic ?? 0, tone: null });
    }
  }
  out.forEach((e, j) => {
    const point = panicSeries[Math.min(j + 1, panicSeries.length - 1)];
    e.t = point?.t ?? null;
    e.tone = tones?.[j] ?? null;
  });
  return out;
}

/** Points on the curve where the dispatcher rushed or was harsh ("you lost them here"). */
export function toneMarkers({ panicSeries, tones }: Pick<CallView, "panicSeries" | "tones">) {
  const marks: { t: number; panic: number; tone: "rushed" | "harsh"; index: number }[] = [];
  (tones ?? []).forEach((tone, i) => {
    const p = panicSeries[i + 1];
    if (p && (tone === "rushed" || tone === "harsh")) marks.push({ t: p.t, panic: p.panic, tone, index: i });
  });
  return marks;
}
