"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, CircleDashed, MapPin, PhoneOff, Radio, Timer, TriangleAlert, Zap } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { CityBoard, WaveField } from "@/components/three/lazy";
import { PanicPlot } from "@/components/panic-plot";
import { Debrief } from "@/components/debrief";
import { Replay } from "@/components/replay";
import type { CallView } from "@/lib/call-view";
import { cn } from "cn";
import { latencyStats } from "@/lib/stats";

function mmss(s: number) {
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

function panicColor(p: number) {
  return p >= 70 ? "text-m-red" : p >= 40 ? "text-m-yellow" : "text-m-blue";
}

export function DispatchBoard({ view, demo = false }: { view: CallView; demo?: boolean }) {
  const { scenario: s } = view;
  const revealedIds = new Set(view.revealed.map((r) => r.id));
  const address = view.revealed.find((r) => s.facts.find((f) => f.id === r.id)?.field === "address");
  const incidentKnown = s.facts.some((f) => f.field === "incident" && revealedIds.has(f.id));
  const live = view.status !== "ended";
  const lat = latencyStats(view.turns.map((t) => t.latency));

  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [view.turns.length]);

  return (
    <div className="relative mx-auto flex w-full max-w-[1400px] flex-1 flex-col gap-4 px-4 py-4 sm:px-6">
      {/* Top bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link href="/" className="font-semibold tracking-tight">FIRST RING</Link>
          <span className="text-muted-foreground">/</span>
          {live ? (
            <Badge className="gap-1.5 bg-m-red/15 text-m-red">
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-m-red opacity-75" />
                <span className="relative inline-flex size-2 rounded-full bg-m-red" />
              </span>
              {view.status === "ringing" ? "RINGING" : "LIVE CALL"}
            </Badge>
          ) : (
            <Badge variant="secondary" className="gap-1.5"><PhoneOff className="size-3" /> CALL ENDED</Badge>
          )}
          {demo && <Badge variant="outline">Replay</Badge>}
          {view.difficulty && view.difficulty !== "normal" && (
            <Badge variant="outline" className="border-m-yellow/40 text-m-yellow capitalize">{view.difficulty}</Badge>
          )}
        </div>
        <div className="flex items-center gap-4">
          <span className="text-sm text-muted-foreground">
            {s.caller.name}, {s.caller.age} · <span className="text-foreground">{incidentKnown ? s.incident : "Unknown incident"}</span>
          </span>
          {lat && (
            <Badge
              variant="outline"
              className={cn("gap-1.5 font-mono", lat.p95 <= 1200 ? "border-m-green/50 text-m-green" : lat.p95 <= 2500 ? "border-m-yellow/50 text-m-yellow" : "border-m-red/50 text-m-red")}
              title={`Time from the dispatcher finishing to the caller's first word, over ${lat.count} turns`}
            >
              <Zap className="size-3" /> reply {lat.median}ms median · {lat.p95}ms p95
            </Badge>
          )}
          {(view.talkOvers ?? 0) > 0 && (
            <Badge variant="outline" className="border-m-yellow/50 text-m-yellow" title="Times you talked over the caller mid-sentence">
              talked over {view.talkOvers}x
            </Badge>
          )}
          {view.voiceCues && (view.voiceCues.loud > 0 || view.voiceCues.fast > 0) && (
            <Badge variant="outline" className="border-m-red/50 text-m-red" title="Voice-aware panic: your volume and pace raised the caller's panic">
              voice: {view.voiceCues.loud > 0 && `${view.voiceCues.loud} loud`}{view.voiceCues.loud > 0 && view.voiceCues.fast > 0 && " · "}{view.voiceCues.fast > 0 && `${view.voiceCues.fast} rushed`}
            </Badge>
          )}
          {view.transfer && (
            <Badge variant="outline" className="border-m-blue/50 text-m-blue">
              {view.transfer.stage === "await" ? `briefing ${view.transfer.to.toUpperCase()}…` : `handed to ${view.transfer.to.toUpperCase()}`}
            </Badge>
          )}
          <span className="flex items-center gap-1.5 font-mono text-lg tabular-nums">
            <Timer className="size-4 text-muted-foreground" />
            {mmss(view.elapsed)}
          </span>
        </div>
      </div>

      <div className="grid flex-1 gap-4 lg:grid-cols-12">
        {/* Transcript */}
        <Card className="flex min-h-[420px] flex-col bg-card/70 lg:col-span-4">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-medium tracking-widest text-muted-foreground uppercase">
              <Radio className="size-4" /> Live transcript
            </CardTitle>
          </CardHeader>
          <CardContent className="flex-1 overflow-hidden">
            <ScrollArea className="h-[52vh] pr-3">
              <div className="flex flex-col gap-3">
                {view.turns.length === 0 && (
                  <p className="math text-muted-foreground">Waiting for the dispatcher to answer…</p>
                )}
                <AnimatePresence initial={false}>
                  {view.turns.map((t) => (
                    <motion.div
                      key={t.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={cn("flex flex-col gap-1", t.speaker === "dispatcher" ? "items-end" : "items-start")}
                    >
                      <span className="text-[10px] tracking-widest text-muted-foreground uppercase">
                        {t.speaker === "dispatcher" ? "Dispatcher" : s.caller.name.split(" ")[0] + (s.mode === "dtmf" ? " · keypad" : "")}
                        {t.latency ? <span className="ml-2 font-mono normal-case">{t.latency}ms</span> : null}
                      </span>
                      <p
                        className={cn(
                          "max-w-[90%] rounded-xl px-3 py-2 text-sm leading-relaxed",
                          t.speaker === "dispatcher" ? "bg-m-blue/15 text-foreground" : "math bg-muted text-[15px]",
                          t.speaker !== "dispatcher" && s.mode === "dtmf" && "border border-m-yellow/40 font-mono text-[13px]",
                        )}
                      >
                        {t.text}
                      </p>
                    </motion.div>
                  ))}
                </AnimatePresence>
                <div ref={scrollRef} />
              </div>
            </ScrollArea>
          </CardContent>
        </Card>

        {/* Map + plot */}
        <div className="flex flex-col gap-4 lg:col-span-5">
          <Card className="relative overflow-hidden bg-card/70 p-0">
            <CityBoard target={s.building} found={!!address} className="h-[300px] w-full" />
            <div className="absolute top-3 left-3 right-3 flex items-start justify-between gap-2">
              <AnimatePresence mode="wait">
                {address ? (
                  <motion.div key="addr" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="rounded-lg border border-m-red/40 bg-background/80 px-3 py-2 backdrop-blur">
                    <p className="flex items-center gap-1.5 text-[10px] tracking-widest text-m-red uppercase"><MapPin className="size-3" /> Location locked · {address.at}s</p>
                    <p className="math mt-0.5 text-base">{address.value}</p>
                  </motion.div>
                ) : (
                  <motion.div key="scan" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="rounded-lg border bg-background/70 px-3 py-2 backdrop-blur">
                    <p className="text-[10px] tracking-widest text-m-yellow uppercase">Locating caller…</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </Card>
          <Card className="bg-card/70">
            <CardContent className="pt-2">
              <PanicPlot series={view.panicSeries} className="w-full" />
            </CardContent>
          </Card>
        </div>

        {/* Panic + checklist */}
        <div className="flex flex-col gap-4 lg:col-span-3">
          <Card className="relative overflow-hidden bg-card/70">
            <WaveField intensity={view.panic / 100} rings={false} className="pointer-events-none absolute inset-0 opacity-30" />
            <CardContent className="relative py-6 text-center">
              <p className="text-[10px] tracking-widest text-muted-foreground uppercase">Caller panic</p>
              <motion.p key={view.panic} initial={{ scale: 1.15 }} animate={{ scale: 1 }} className={cn("font-mono text-6xl font-semibold tabular-nums", panicColor(view.panic))}>
                {view.panic}
              </motion.p>
              <p className="math text-sm text-muted-foreground">
                {view.panic >= 80 ? "hysterical" : view.panic >= 60 ? "panicked" : view.panic >= 35 ? "scared, focused" : "steady"}
              </p>
            </CardContent>
          </Card>

          <Card className="flex-1 bg-card/70">
            <CardHeader className="pb-1">
              <CardTitle className="text-sm font-medium tracking-widest text-muted-foreground uppercase">Call checklist</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-1.5">
              {s.facts.filter((f) => f.critical || revealedIds.has(f.id)).map((f) => {
                const r = view.revealed.find((x) => x.id === f.id);
                return (
                  <motion.div key={f.id} layout className={cn("flex items-start gap-2 rounded-md px-2 py-1.5 text-sm", r ? "bg-m-green/10" : "")}>
                    {r ? <Check className="mt-0.5 size-4 shrink-0 text-m-green" /> : f.field === "hazard" ? <TriangleAlert className="mt-0.5 size-4 shrink-0 text-muted-foreground" /> : <CircleDashed className="mt-0.5 size-4 shrink-0 text-muted-foreground" />}
                    <div>
                      <p className={r ? "text-foreground" : "text-muted-foreground"}>{f.label}</p>
                      {r && f.field !== "address" && <p className="text-xs text-muted-foreground">{r.value}</p>}
                    </div>
                  </motion.div>
                );
              })}
              <p className="mt-2 text-[10px] tracking-widest text-muted-foreground uppercase">Instructions</p>
              {s.instructions.map((i) => {
                const done = view.given.includes(i.id);
                return (
                  <div key={i.id} className={cn("flex items-center gap-2 rounded-md px-2 py-1 text-sm", done ? "bg-m-blue/10" : "")}>
                    {done ? <Check className="size-4 text-m-blue" /> : <CircleDashed className="size-4 text-muted-foreground" />}
                    <span className={done ? "" : "text-muted-foreground"}>{i.label}</span>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>
      </div>

      <AnimatePresence>{view.debrief && <Debrief debrief={view.debrief} callerName={s.caller.name} shareId={demo ? undefined : view.id} />}</AnimatePresence>

      {!live && view.debrief && !demo && <Replay view={view} />}

      {!live && !view.debrief && (
        <p className="text-center text-sm text-muted-foreground">Supervisor is reviewing the call…</p>
      )}
      {demo && view.debrief && (
        <div className="flex justify-center pb-6">
          <Button render={<Link href="/" />}>Start your own shift</Button>
        </div>
      )}
    </div>
  );
}
