import Link from "next/link";
import { publicCalls, type PublicCall } from "@/lib/db";
import { getScenario } from "@/lib/scenarios";

export const metadata = { title: "Best calls · First Ring" };
export const dynamic = "force-dynamic";

async function load(): Promise<PublicCall[]> {
  try {
    return await publicCalls();
  } catch {
    return []; // DB not migrated yet, or unreachable: show the empty state instead of an error page
  }
}

export default async function BestCalls() {
  const calls = await load();
  return (
    <main className="number-plane flex flex-1 flex-col">
      <div className="mx-auto w-full max-w-4xl px-4 pt-6 pb-16 sm:px-6">
        <div className="mb-6 flex items-center justify-between">
          <Link href="/" className="font-semibold tracking-tight">FIRST RING</Link>
          <span className="text-xs tracking-widest text-muted-foreground uppercase">Training simulation</span>
        </div>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Best calls</h1>
        <p className="mt-2 mb-6 max-w-2xl text-muted-foreground">
          Calls trainees chose to share, highest score first. Open one to replay the transcript and panic curve, then try to beat it.
        </p>
        {calls.length === 0 ? (
          <p className="text-muted-foreground">No shared calls yet. Finish a call and press “Add to Best calls”.</p>
        ) : (
          <ol className="flex flex-col gap-2">
            {calls.map((c, i) => {
              const s = getScenario(c.scenario_id);
              return (
                <li key={c.id}>
                  <Link href={`/call/${c.id}`} className="flex items-center gap-4 rounded-lg border bg-card/80 px-4 py-3 transition-colors hover:bg-muted">
                    <span className="w-6 font-mono text-muted-foreground">{i + 1}</span>
                    <span className="font-mono text-2xl font-semibold tabular-nums">{c.score}</span>
                    <span className="flex-1">
                      <span className="block font-medium">{s.caller.name} · {s.incident}</span>
                      <span className="block text-sm text-muted-foreground">{c.rank ?? "Graded"} · {c.difficulty ?? "normal"}</span>
                    </span>
                    <span className="text-sm text-muted-foreground">Replay →</span>
                  </Link>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </main>
  );
}
