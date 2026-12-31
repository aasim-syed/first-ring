// Last resort when every model refuses (free-tier limits, outage): keyword matching picks what the
// dispatcher asked, and the caller answers with the scenario's own facts. Plainer, but the call goes on.
import type { Fact, Scenario } from "./scenarios";

const STOP = new Set("a an the is are was am be you your u she her he him his it its they them of in on to at for with and or what whats how do does can could any there have has had did me my i we our tell say ask asking".split(" "));

const words = (t: string) => t.toLowerCase().replace(/['’]/g, "").match(/[a-z0-9]+/g) ?? [];

/** A cue such as "address / where are you" matches when enough of one phrase's words were said. */
function matches(cue: string, said: Set<string>, share: number) {
  return cue
    .replace(/\([^)]*\)/g, "")
    .split("/")
    .some((phrase) => {
      const need = words(phrase).filter((w) => !STOP.has(w));
      const hit = need.filter((w) => said.has(w)).length;
      return need.length > 0 && hit >= Math.ceil(need.length * share);
    });
}

export function offlineAnalyse(s: Scenario, utterance: string) {
  const said = new Set(words(utterance));
  const questions = utterance.match(/\?/g)?.length ?? 0;
  const tone: "harsh" | "rushed" | "empathetic" | "neutral" = /shut up|stupid|your (own )?fault|calm down|stop (yelling|crying|screaming)|hurry up|wast(e|ing)/i.test(utterance)
    ? "harsh"
    : questions >= 3
      ? "rushed"
      : /doing (great|well|good)|help is (on the way|coming)|i'?m (right )?here|i'?m with you/i.test(utterance)
        ? "empathetic"
        : "neutral";
  return {
    asked: s.facts.filter((f) => matches(f.askCue, said, 1)).map((f) => f.id),
    gave: questions ? [] : s.instructions.filter((i) => matches(i.cue.replace(/^tell (him|her|them) (not )?(to )?/i, ""), said, 0.5)).map((i) => i.id),
    tone,
  };
}

export function offlineReply(
  s: Scenario,
  p: { first: boolean; wrapUp: boolean; revealed: Fact[]; said: string[]; given: boolean; blocked: boolean },
) {
  if (p.wrapUp) return s.closing;
  const parts = p.first ? [s.caller.opening] : [];
  if (p.given) parts.push("Okay... okay, I'm doing it now.");
  if (!p.first && p.said.length) parts.push(`Um... ${p.said.join(". ")}.`);
  if (!parts.length) parts.push(p.blocked ? "I... I can't think, please, help me!" : "Please hurry... what do you need to know?");
  return parts.join(" ");
}
