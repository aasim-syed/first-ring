// Picks the next caller for a player's weakest skill. Server-only (reads scenario facts).
import { POOL, type Scenario } from "./scenarios";

const WHY: Record<string, string> = {
  Location: "finding the address is the hard part of this call",
  Incident: "the real emergency takes several questions to uncover",
  "Patient / people": "it's full of patient details you have to ask about",
  Hazards: "it hides hazards you only find if you ask",
  Instructions: "it needs several instructions from you",
  "Caller control": "the caller starts highly panicked, so staying steady is the whole game",
  Listening: "the caller starts highly panicked: let them finish each sentence",
};

/** How well a scenario trains a given skill (higher = better practice). */
function fit(s: Scenario, label: string): number {
  const crit = (f: string) => s.facts.filter((x) => x.critical && x.field === f);
  switch (label) {
    case "Location": {
      const addr = s.facts.filter((f) => f.field === "address" && f.critical);
      const gate = Math.min(...addr.map((f) => f.maxPanic ?? 100));
      return (100 - gate) / 5 + (addr.some((f) => f.wrongFirst) ? 6 : 0) + (s.initialPanic > 70 ? 2 : 0);
    }
    case "Incident": return crit("incident").length * 5;
    case "Patient / people": return crit("patient").length * 5;
    case "Hazards": return crit("hazard").length * 5;
    case "Instructions": return s.instructions.length * 3 + s.events.length;
    case "Caller control":
    case "Listening": return s.initialPanic / 5;
    default: return 0;
  }
}

export function recommend(label: string, avoid: string[] = []): { id: string; name: string; reason: string } | null {
  const ranked = POOL.map((s) => ({ s, f: fit(s, label) + (avoid.includes(s.id) ? -4 : 0) })).sort((a, b) => b.f - a.f);
  const top = ranked[0];
  if (!top || top.f <= 0) return null;
  return { id: top.s.id, name: `${top.s.caller.name} · ${top.s.incident.toLowerCase()}`, reason: WHY[label] ?? "it targets your weakest area" };
}
