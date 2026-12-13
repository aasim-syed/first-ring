// Recent calls feed for the landing page ("live now").
import { connection } from "next/server";
import { recentCalls } from "@/lib/db";
import { getScenario } from "@/lib/scenarios";
import { maskPhone } from "@/lib/twilio";


export async function GET() {
  await connection();
  const rows = await recentCalls(8);
  return Response.json(
    rows.map((r) => ({
      id: r.id,
      status: r.status,
      score: r.score,
      caller: getScenario(r.scenario_id).caller.name,
      incident: getScenario(r.scenario_id).incident,
      phone: maskPhone(r.phone),
      createdAt: r.created_at,
    })),
  );
}
