// Scenario creator: POST a plain-English description, get back a playable caller.
import { z } from "zod";
import { customScenariosLastMinute, saveCustomScenario } from "@/lib/db";
import { CreatorError, generateScenario } from "@/lib/creator";

const Body = z.object({
  description: z.string().trim().min(20, "Describe the caller in a sentence or two (20+ characters).").max(800, "Keep it under 800 characters."),
  creatorId: z.string().uuid().optional(),
});

export const maxDuration = 60;

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });

  // Every draft costs LLM quota: keep a burst of visitors from draining it.
  if ((await customScenariosLastMinute()) >= 4) {
    return Response.json({ error: "The scenario desk is busy. Try again in a minute." }, { status: 429 });
  }

  const id = "c" + crypto.randomUUID().replace(/-/g, "").slice(0, 16);
  try {
    const scenario = await generateScenario(parsed.data.description, id);
    await saveCustomScenario(id, scenario, parsed.data.description, parsed.data.creatorId ?? null);
    // The author sees the whole bible (they wrote it); trainees only ever get publicScenario().
    return Response.json({ id, scenario });
  } catch (err) {
    if (err instanceof CreatorError) return Response.json({ error: err.message }, { status: 422 });
    console.error("create scenario", err);
    return Response.json({ error: "Couldn't draft that caller. Try again in a moment." }, { status: 502 });
  }
}
