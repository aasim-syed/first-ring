import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { ArrowDownRight, ArrowRight, ArrowUpRight, Flame } from "lucide-react";
import { getTeamByToken, teamCalls } from "@/lib/db";
import { rollUp, type CallSummary } from "@/lib/coaching";
import { dailyKey } from "@/lib/daily";
import { Badge } from "@/components/ui/badge";

export const metadata = { title: "Team dashboard · First Ring", robots: { index: false, follow: false } };

function Spark({ scores }: { scores: number[] }) {
  if (scores.length < 2) return <span className="text-xs text-muted-foreground">too few calls</span>;
  const w = 96, h = 28;
  const pts = scores.map((s, i) => `${(i / (scores.length - 1)) * w},${h - (s / 100) * h}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-7 w-24" role="img" aria-label={`Recent scores ${scores.join(", ")}`}>
      <polyline points={pts} fill="none" stroke="var(--m-blue)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

async function Board({ params }: { params: Promise<{ token: string }> }) {
  await connection();
  const { token } = await params;
  const team = /^[0-9a-f]{40}$/.test(token) ? await getTeamByToken(token).catch(() => null) : null;
  if (!team) return <p className="text-muted-foreground">No team found for this link.</p>;

  const calls = (await teamCalls(team.code)) as CallSummary[];
  const rows = rollUp(calls, dailyKey());
  const avg = rows.length ? Math.round(rows.reduce((a, r) => a + r.avg * r.calls, 0) / calls.length) : 0;

  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{team.name}</h1>
      <p className="mt-2 mb-6 text-muted-foreground">
        Join code <span className="font-mono text-foreground">{team.code}</span> · {rows.length} trainees · {calls.length} calls · team average {avg}
      </p>
      {rows.length === 0 ? (
        <p className="text-muted-foreground">
          No finished calls yet. Send trainees to <span className="font-mono text-foreground">/practice?team={team.code}</span>.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-card/70">
          <table className="w-full text-left text-sm">
            <thead className="text-xs tracking-widest text-muted-foreground uppercase">
              <tr>
                {["Trainee", "Calls", "Avg", "Best", "Trend", "Last 12", "Needs work on", "Streak", "Badges"].map((h) => (
                  <th key={h} className="px-3 py-2 font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.player} className="border-t">
                  <td className="px-3 py-2 font-medium">{r.player}</td>
                  <td className="px-3 py-2 font-mono tabular-nums">{r.calls}</td>
                  <td className="px-3 py-2 font-mono text-base font-semibold tabular-nums">{r.avg}</td>
                  <td className="px-3 py-2 font-mono tabular-nums">{r.best}</td>
                  <td className="px-3 py-2">
                    {r.trend === null ? <span className="text-muted-foreground">·</span> : r.trend > 2 ? (
                      <span className="flex items-center gap-1 text-m-green"><ArrowUpRight className="size-4" />+{r.trend}</span>
                    ) : r.trend < -2 ? (
                      <span className="flex items-center gap-1 text-m-red"><ArrowDownRight className="size-4" />{r.trend}</span>
                    ) : (
                      <span className="flex items-center gap-1 text-muted-foreground"><ArrowRight className="size-4" />flat</span>
                    )}
                  </td>
                  <td className="px-3 py-2"><Spark scores={r.scores} /></td>
                  <td className="px-3 py-2">{r.weakest ? <Badge variant="outline">{r.weakest.label} · {r.weakest.pct}%</Badge> : "·"}</td>
                  <td className="px-3 py-2">{r.streak > 0 ? <span className="flex items-center gap-1"><Flame className="size-4 text-m-gold" />{r.streak}</span> : "·"}</td>
                  <td className="px-3 py-2 font-mono tabular-nums">{r.badges}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 text-xs text-muted-foreground">Sorted with the lowest average first, so the people who need help are on top. Keep this link private.</p>
    </>
  );
}

export default function TeamDashboard(props: PageProps<"/trainer/[token]">) {
  return (
    <main className="number-plane flex flex-1 flex-col">
      <div className="mx-auto w-full max-w-[1400px] px-4 pt-6 pb-16 sm:px-6">
        <div className="mb-6 flex items-center justify-between">
          <Link href="/" className="font-semibold tracking-tight">FIRST RING</Link>
          <span className="text-xs tracking-widest text-muted-foreground uppercase">Trainer dashboard</span>
        </div>
        <Suspense fallback={<p className="text-muted-foreground">Loading team…</p>}>
          <Board params={props.params} />
        </Suspense>
      </div>
    </main>
  );
}
