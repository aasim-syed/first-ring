"use client";

// Post-call replay: scrub (or play) through the exchanges and watch the panic
// curve and transcript rebuild. Red rings mark where the dispatcher rushed the caller.
// Audio is not recorded, so this replays the transcript, not the sound.
import { useEffect, useMemo, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PanicPlot } from "@/components/panic-plot";
import type { CallView } from "@/lib/call-view";
import { buildReplay, toneMarkers } from "@/lib/replay";
import { cn } from "cn";

export function Replay({ view }: { view: CallView }) {
  const exchanges = useMemo(() => buildReplay(view), [view]);
  const marks = useMemo(() => toneMarkers(view), [view]);
  const [idx, setIdx] = useState(exchanges.length - 1);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => {
      setIdx((i) => {
        if (i >= exchanges.length - 1) {
          setPlaying(false);
          return i;
        }
        return i + 1;
      });
    }, 1800);
    return () => clearInterval(t);
  }, [playing, exchanges.length]);

  if (exchanges.length < 2) return null;
  const cur = exchanges[idx];
  const shown = exchanges.slice(0, idx + 1);

  return (
    <Card className="bg-card/70">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium tracking-widest text-muted-foreground uppercase">Call replay</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-3">
          <PanicPlot
            series={view.panicSeries.slice(0, idx + 2)}
            markers={marks.filter((m) => m.index <= idx)}
            className="w-full"
          />
          <div className="flex items-center gap-3">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                if (idx >= exchanges.length - 1) setIdx(0);
                setPlaying((p) => !p);
              }}
            >
              {playing ? <Pause /> : idx >= exchanges.length - 1 ? <RotateCcw /> : <Play />}
              {playing ? "Pause" : idx >= exchanges.length - 1 ? "Replay" : "Play"}
            </Button>
            <input
              type="range"
              min={0}
              max={exchanges.length - 1}
              value={idx}
              onChange={(e) => {
                setPlaying(false);
                setIdx(Number(e.target.value));
              }}
              className="flex-1 accent-[var(--m-blue)]"
              aria-label="Scrub through the call"
            />
            <span className="font-mono text-sm tabular-nums text-muted-foreground">
              {cur.t ?? 0}s · panic {cur.panic}
            </span>
          </div>
          {cur.tone && (
            <p className={cn("text-sm", cur.tone === "rushed" || cur.tone === "harsh" ? "text-m-red" : "text-muted-foreground")}>
              Your tone here: <span className="font-medium">{cur.tone}</span>
              {cur.tone === "rushed" && ", several questions at once pushed their panic up."}
              {cur.tone === "harsh" && ", a sharp tone made the caller fall apart."}
            </p>
          )}
        </div>
        <div className="flex max-h-72 flex-col gap-2 overflow-y-auto pr-1">
          {shown.map((e, i) => (
            <div key={i} className={cn("flex flex-col gap-1", i === idx ? "" : "opacity-60")}>
              {e.dispatcher && <p className="max-w-[90%] self-start rounded-xl bg-m-blue/15 px-3 py-1.5 text-sm">{e.dispatcher}</p>}
              {e.caller && <p className="math max-w-[90%] self-end rounded-xl bg-muted px-3 py-1.5 text-[15px]">{e.caller}</p>}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
