"use client";

import { useEffect, useState } from "react";
import { DispatchBoard } from "@/components/dispatch-board";
import type { CallView } from "@/lib/call-view";
import { DEMO_DURATION, demoView } from "@/lib/demo";

export function LiveCall({ id }: { id: string }) {
  const demo = id === "demo";
  const [view, setView] = useState<CallView | null>(demo ? demoView(0) : null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (demo) {
      const start = Date.now();
      const t = setInterval(() => {
        const sec = Math.floor((Date.now() - start) / 1000);
        setView(demoView(sec));
        if (sec > DEMO_DURATION) clearInterval(t);
      }, 500);
      return () => clearInterval(t);
    }

    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const res = await fetch(`/api/calls/${id}`, { cache: "no-store" });
        if (!res.ok) throw new Error(res.status === 404 ? "Call not found" : "Couldn't load call");
        const data: CallView = await res.json();
        if (!alive) return;
        setView(data);
        if (data.status === "ended" && data.debrief) return; // done
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : "Error");
      }
      timer = setTimeout(poll, 1000);
    };
    poll();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [id, demo]);

  if (!view) {
    return <p className="math m-auto text-muted-foreground">{error ?? "Patching you into the dispatch board…"}</p>;
  }
  return <DispatchBoard view={view} demo={demo} />;
}
