import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { BrowserCall } from "@/components/browser-call";
import { ProgressCard } from "@/components/progress-card";
import { dailyLeaderboard, type DailyEntry } from "@/lib/db";
import { dailyKey, dailyScenarioId } from "@/lib/daily";
import { getScenario } from "@/lib/scenarios";

export const metadata = { title: "Daily challenge · First Ring" };

async function Board({ keyDay }: { keyDay: string }) {
  let rows: DailyEntry[] = [];
  try {
    rows = await dailyLeaderboard(keyDay);
  } catch {
    // DB not migrated yet or unreachable: show the empty state
  }
  if (rows.length === 0) return <p className="text-muted-foreground">No scores yet today. Be the first.</p>;
  return (
    <ol className="flex flex-col gap-1.5">
      {rows.map((r, i) => (
        <li key={r.id}>
          <Link href={`/call/${r.id}`} className="flex items-center gap-3 rounded-md border bg-card/80 px-3 py-2 hover:bg-muted">
            <span className="w-5 font-mono text-muted-foreground">{i + 1}</span>
            <span className="flex-1 truncate">{r.player}</span>
            <span className="font-mono text-lg font-semibold tabular-nums">{r.score}</span>
          </Link>
        </li>
      ))}
    </ol>
  );
}

async function Content() {
  await connection(); // "today" is per-request, never baked in at build time
  const key = dailyKey();
  const s = getScenario(dailyScenarioId(key));
  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Daily challenge · {key}</h1>
      <p className="mt-2 mb-6 max-w-2xl text-muted-foreground">
        Same caller for everyone, hard difficulty, three attempts. Today: <span className="text-foreground">{s.caller.name}, {s.incident.toLowerCase()}</span>.
        Resets at midnight UTC.
      </p>
      <div className="mb-6">
        <ProgressCard />
      </div>
      <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <BrowserCall daily />
        <aside>
          <h2 className="mb-3 text-sm font-medium tracking-widest text-muted-foreground uppercase">Today&apos;s top scores</h2>
          <Board keyDay={key} />
        </aside>
      </div>
    </>
  );
}

export default function DailyPage() {
  return (
    <main className="number-plane flex flex-1 flex-col">
      <div className="mx-auto w-full max-w-[1400px] px-4 pt-6 pb-16 sm:px-6">
        <div className="mb-6 flex items-center justify-between">
          <Link href="/" className="font-semibold tracking-tight">FIRST RING</Link>
          <span className="text-xs tracking-widest text-muted-foreground uppercase">Training simulation</span>
        </div>
        <Suspense fallback={<p className="text-muted-foreground">Loading today&apos;s challenge…</p>}>
          <Content />
        </Suspense>
      </div>
    </main>
  );
}
