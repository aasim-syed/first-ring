import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { healthStats } from "@/lib/db";
import { latencyStats } from "@/lib/stats";

export const metadata = { title: "Status · First Ring" };

async function Health() {
  await connection(); // always fresh
  let h: Awaited<ReturnType<typeof healthStats>> | null = null;
  try {
    h = await healthStats();
  } catch {
    h = null;
  }
  const lat = h ? latencyStats(h.latencies) : null;
  const rows: [string, string][] = [
    ["Database", h ? "up" : "unreachable"],
    ["Calls in the last 24 h", h ? String(h.calls24h) : "n/a"],
    ["Graded by the AI supervisor in the last 24 h", h ? String(h.graded24h) : "n/a"],
    ["Graded by the AI supervisor, all time", h ? String(h.gradedAll) : "n/a"],
    ["Caller reply time, median", lat ? `${lat.median} ms` : "no data yet"],
    ["Caller reply time, p95", lat ? `${lat.p95} ms` : "no data yet"],
    ["Turns measured", lat ? String(lat.count) : "0"],
  ];
  return (
    <>
      <dl className="grid gap-2">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-baseline justify-between rounded-lg border bg-card/80 px-4 py-3">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="font-mono text-lg tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-sm text-muted-foreground">
        Reply time is measured per turn on the server, from the end of the dispatcher&apos;s sentence to the first words of the
        caller&apos;s answer,{" "}
        {h?.recent === false ? "over the most recent turns measured (none in the last 24 hours)" : "over the last 24 hours"} (up to 500 turns). It excludes speech-to-text and phone-network delay.
      </p>
    </>
  );
}

export default function Status() {
  return (
    <main className="calm-wash flex flex-1 flex-col">
      <div className="mx-auto w-full max-w-3xl px-4 pt-6 pb-16 sm:px-6">
        <div className="mb-6 flex items-center justify-between">
          <Link href="/" className="font-semibold tracking-tight">FIRST RING</Link>
          <span className="text-xs text-muted-foreground">Training simulation</span>
        </div>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Live status</h1>
        <p className="mt-2 mb-6 max-w-2xl text-muted-foreground">Measured from real calls. No phone numbers or transcripts are shown here.</p>
        <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
          <Health />
        </Suspense>
      </div>
    </main>
  );
}
