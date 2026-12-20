"use client";

// Take a First Ring call in the browser via the Twilio Voice JS SDK.
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Loader2, Mic, MicOff, Phone, PhoneOff } from "lucide-react";
import { toast } from "sonner";
import type { Call, Device } from "@twilio/voice-sdk";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { LiveCall } from "@/app/call/[id]/live-call";
import { cn } from "cn";
import { DIFFICULTY_PICKS, PICKS } from "@/lib/picks";
import { getPlayerId } from "@/lib/player-client";

type Phase = "idle" | "connecting" | "live" | "ended";

const PICK_OPTIONS = [{ id: undefined, label: "Surprise me" }, ...PICKS] as { id: string | undefined; label: string }[];

export function BrowserCall({ daily = false }: { daily?: boolean }) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [pick, setPick] = useState<string | undefined>(undefined);
  const [difficulty, setDifficulty] = useState<string>("normal");
  const [player, setPlayer] = useState("");
  const [callId, setCallId] = useState<string | null>(null);
  /** A trainer-made caller, from a /practice?c=<id> link. */
  const [custom, setCustom] = useState<{ id: string; title: string; name: string; incident: string } | null>(null);
  const [muted, setMuted] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const device = useRef<Device | null>(null);
  const call = useRef<Call | null>(null);

  useEffect(() => {
    if (phase !== "live") return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [phase]);

  useEffect(() => () => device.current?.destroy(), []);
  useEffect(() => {
    if (daily) setPlayer(localStorage.getItem("fr-player") ?? "");
  }, [daily]);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("c");
    if (daily || !id || !/^c[0-9a-f]{16}$/.test(id)) return;
    fetch(`/api/scenarios/${id}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((s) => s && setCustom({ id, title: s.title, name: s.caller.name, incident: s.incident }))
      .catch(() => {});
  }, [daily]);

  async function answer() {
    if (daily) localStorage.setItem("fr-player", player);
    setPhase("connecting");
    setSeconds(0);
    try {
      await navigator.mediaDevices.getUserMedia({ audio: true }).then((s) => s.getTracks().forEach((t) => t.stop()));
      const res = await fetch("/api/browser-call", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          daily
            ? { daily: true, player, playerId: getPlayerId() }
            : { scenario: pick, difficulty, custom: custom?.id, playerId: getPlayerId() },
        ),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Couldn't start the call");

      const { Device } = await import("@twilio/voice-sdk");
      device.current?.destroy();
      const d = new Device(data.token, { codecPreferences: ["opus", "pcmu"] as never, closeProtection: true });
      device.current = d;

      const c = await d.connect({ params: { callId: data.callId } });
      call.current = c;
      setCallId(data.callId);
      c.on("accept", () => setPhase("live"));
      c.on("disconnect", () => setPhase("ended"));
      c.on("cancel", () => setPhase("ended"));
      c.on("error", (e: { message?: string }) => {
        toast.error(e?.message ?? "Call error");
        setPhase("ended");
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Couldn't start the call";
      toast.error(msg.includes("Permission") || msg.includes("NotAllowed") ? "Microphone access is needed to take the call." : msg);
      setPhase("idle");
    }
  }

  function hangUp() {
    call.current?.disconnect();
    setPhase("ended");
  }

  function toggleMute() {
    const next = !muted;
    call.current?.mute(next);
    setMuted(next);
  }

  const mmss = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

  if (phase === "idle") {
    return (
      <div className="flex flex-col gap-3">
        {daily && (
          <label className="flex max-w-sm flex-col gap-1 text-sm text-muted-foreground">
            Your nickname (shown on the leaderboard)
            <input
              value={player}
              onChange={(e) => setPlayer(e.target.value)}
              maxLength={20}
              placeholder="e.g. NightOwl"
              className="rounded-md border bg-background px-3 py-2 text-base text-foreground"
            />
          </label>
        )}
        {custom && (
          <p className="max-w-xl rounded-lg border border-m-blue/40 bg-m-blue/10 px-3 py-2 text-sm">
            Trainer-made caller: <span className="font-medium">{custom.name}</span> · {custom.incident}. {" "}
            <button className="underline underline-offset-2" onClick={() => setCustom(null)}>Play the built-in callers instead</button>
          </p>
        )}
        <div className={cn("flex flex-wrap gap-2", (daily || custom) && "hidden")}>
          {PICK_OPTIONS.map((p) => (
            <button
              key={p.label}
              onClick={() => setPick(p.id)}
              className={cn(
                "rounded-full border px-3 py-1 text-sm transition-colors",
                pick === p.id ? "border-m-blue bg-m-blue/15 text-foreground" : "text-muted-foreground hover:bg-muted",
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className={cn("flex flex-wrap items-center gap-2", daily && "hidden")} role="group" aria-label="Difficulty">
          <span className="text-sm text-muted-foreground">Difficulty</span>
          {DIFFICULTY_PICKS.map((d) => (
            <button
              key={d.id}
              onClick={() => setDifficulty(d.id)}
              className={cn(
                "rounded-full border px-3 py-1 text-sm transition-colors",
                difficulty === d.id ? "border-m-yellow bg-m-yellow/15 text-foreground" : "text-muted-foreground hover:bg-muted",
              )}
            >
              {d.label}
            </button>
          ))}
        </div>
        <div>
          <Button size="lg" className="h-12 gap-2 px-5 text-base" onClick={answer} disabled={daily && player.trim().length < 2}>
            <span className="relative flex size-2.5">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary-foreground opacity-60" />
              <span className="relative inline-flex size-2.5 rounded-full bg-primary-foreground" />
            </span>
            <Phone /> {daily ? "Take today's challenge" : "Answer a call in your browser"}
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">Uses your microphone · about 2 minutes · works from any country.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <AnimatePresence>
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
          <Card className="border-m-red/30 bg-card/80 backdrop-blur">
            <CardContent className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="flex items-center gap-3">
                {phase === "connecting" ? (
                  <Loader2 className="size-5 animate-spin text-m-yellow" />
                ) : phase === "live" ? (
                  <span className="relative flex size-3">
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-m-red opacity-75" />
                    <span className="relative inline-flex size-3 rounded-full bg-m-red" />
                  </span>
                ) : (
                  <PhoneOff className="size-5 text-muted-foreground" />
                )}
                <span className="font-medium">
                  {phase === "connecting" ? "Connecting…" : phase === "live" ? "On the line" : "Call ended"}
                </span>
                {phase !== "connecting" && <span className="font-mono text-muted-foreground tabular-nums">{mmss}</span>}
              </div>
              <div className="flex gap-2">
                {phase === "live" && (
                  <>
                    <Button variant="outline" onClick={toggleMute}>
                      {muted ? <MicOff /> : <Mic />} {muted ? "Unmute" : "Mute"}
                    </Button>
                    <Button variant="destructive" onClick={hangUp}>
                      <PhoneOff /> Hang up
                    </Button>
                  </>
                )}
                {phase === "ended" && (
                  <Button
                    onClick={() => {
                      setCallId(null);
                      setPhase("idle");
                    }}
                  >
                    <Phone /> Take another call
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </AnimatePresence>
      {callId && <LiveCall key={callId} id={callId} />}
    </div>
  );
}
