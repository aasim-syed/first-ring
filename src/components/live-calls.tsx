"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type Row = { id: string; status: string; score: number | null; caller: string; incident: string; phone: string; createdAt: string };

export function LiveCalls() {
  const [rows, setRows] = useState<Row[] | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/calls")
        .then((r) => (r.ok ? r.json() : []))
        .then((d) => alive && setRows(d))
        .catch(() => alive && setRows([]));
    load();
    const t = setInterval(load, 5000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  return (
    <Card className="h-full bg-card/60">
      <CardHeader>
        <CardTitle>Dispatch log</CardTitle>
        <CardDescription>Recent calls. Click a live one to watch the dispatch board in real time.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-1">
        {rows === null && <p className="text-sm text-muted-foreground">Loading…</p>}
        {rows?.length === 0 && (
          <p className="text-sm text-muted-foreground">
            No calls yet. Start a shift, or <Link className="text-m-blue underline-offset-4 hover:underline" href="/call/demo">watch the demo</Link>.
          </p>
        )}
        {rows?.map((r) => (
          <Link key={r.id} href={`/call/${r.id}`} className="flex items-center justify-between rounded-lg px-3 py-2 transition-colors hover:bg-muted">
            <div className="flex items-center gap-3">
              {r.status === "live" ? (
                <span className="relative flex size-2">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-m-red opacity-75" />
                  <span className="relative inline-flex size-2 rounded-full bg-m-red" />
                </span>
              ) : (
                <span className="size-2 rounded-full bg-muted-foreground/40" />
              )}
              <span className="font-medium">{r.caller}</span>
              <span className="hidden text-sm text-muted-foreground sm:inline">{r.incident}</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-mono text-xs text-muted-foreground">{r.phone}</span>
              {r.score !== null ? <Badge variant="secondary" className="font-mono">{r.score}</Badge> : <Badge variant="outline">{r.status}</Badge>}
            </div>
          </Link>
        ))}
      </CardContent>
    </Card>
  );
}
