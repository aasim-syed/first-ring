"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { PhoneIncoming, Trophy } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { WaveField } from "@/components/three/lazy";
import { LiveCall } from "../../call/[id]/live-call";
import { rankFor } from "@/lib/rank";

type Shift = {
  id: string;
  status: string;
  total: number;
  index: number;
  calls: { id: string; status: string; score: number | null; rank: string | null; caller: string; incident: string }[];
};

export function ShiftView({ id }: { id: string }) {
  const [shift, setShift] = useState<Shift | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch(`/api/shifts/${id}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => alive && d && setShift(d));
    load();
    const t = setInterval(load, 2000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [id]);

  if (!shift) return <p className="math m-auto text-muted-foreground">Starting your shift…</p>;

  const current = [...shift.calls].reverse().find((c) => c.status !== "ended");
  const done = shift.calls.filter((c) => c.score !== null);
  const finished = shift.status === "done" && done.length === shift.calls.length && !current;
  const avg = done.length ? Math.round(done.reduce((a, c) => a + (c.score ?? 0), 0) / done.length) : 0;

  return (
    <div className="flex flex-1 flex-col">
      {/* Shift progress strip */}
      <div className="mx-auto flex w-full max-w-[1400px] flex-wrap items-center gap-2 px-4 pt-4 sm:px-6">
        <span className="mr-2 text-xs tracking-widest text-muted-foreground uppercase">Shift</span>
        {Array.from({ length: shift.total }, (_, i) => {
          const c = shift.calls[i];
          return (
            <Badge key={i} variant={c?.status === "ended" ? "secondary" : c ? "default" : "outline"} className="font-mono">
              {i + 1}. {c ? c.caller.split(" ")[0] : "?"}
              {c?.score !== null && c?.score !== undefined ? ` · ${c.score}` : ""}
            </Badge>
          );
        })}
      </div>

      {current ? (
        <LiveCall key={current.id} id={current.id} />
      ) : finished ? (
        <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="mx-auto mt-10 w-full max-w-xl px-4">
          <Card className="text-center">
            <CardHeader>
              <Trophy className="mx-auto size-8 text-m-yellow" />
              <CardTitle className="text-2xl">Shift complete</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col items-center gap-4">
              <p className="font-mono text-6xl font-semibold">{avg}</p>
              <Badge className="bg-m-yellow/15 text-m-yellow">{rankFor(avg)}</Badge>
              <div className="flex w-full flex-col gap-1">
                {done.map((c) => (
                  <Link key={c.id} href={`/call/${c.id}`} className="flex justify-between rounded-md px-3 py-2 hover:bg-muted">
                    <span>{c.caller} · <span className="text-muted-foreground">{c.incident}</span></span>
                    <span className="font-mono">{c.score}</span>
                  </Link>
                ))}
              </div>
              <Button render={<Link href="/" />}>Back to dispatch</Button>
            </CardContent>
          </Card>
        </motion.div>
      ) : (
        <div className="relative m-auto flex flex-col items-center gap-3 py-16 text-center">
          <WaveField intensity={0.25} className="h-56 w-[min(90vw,520px)]" />
          <PhoneIncoming className="size-6 animate-pulse text-m-yellow" />
          <p className="text-lg">Stand by, dispatcher.</p>
          <p className="math text-muted-foreground">The next call is coming in…</p>
        </div>
      )}
    </div>
  );
}
