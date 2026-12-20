// Trainer dashboard: create a team. Returns the join code (share it) and a private dashboard link (keep it).
import { z } from "zod";
import { createTeam, teamsLastMinute } from "@/lib/db";
import { newTeamCode } from "@/lib/coaching";

const Body = z.object({ name: z.string().trim().min(2, "Give your team a name.").max(40) });

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  if ((await teamsLastMinute()) >= 3) return Response.json({ error: "Too many new teams right now. Try again in a minute." }, { status: 429 });

  const adminToken = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "").slice(0, 8);
  for (let attempt = 0; attempt < 4; attempt++) {
    const code = newTeamCode();
    try {
      await createTeam(code, parsed.data.name, adminToken);
      return Response.json({ code, adminToken });
    } catch {
      // code collision (unique violation): try another
    }
  }
  return Response.json({ error: "Couldn't create the team. Try again." }, { status: 500 });
}
