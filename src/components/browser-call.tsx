"use client";

// Take a First Ring call in the browser via the Twilio Voice JS SDK.
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Keyboard, Loader2, Mic, MicOff, Phone, PhoneOff, Send } from "lucide-react";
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
  /** Accessible mode: type instead of speaking (no microphone). */
  const [textMode, setTextMode] = useState(false);
  const [typed, setTyped] = useState("");
  const [sending, setSending] = useState(false);
  /** Trainer dashboard: optional team code (+ the nickname field below). */
  const [team, setTeam] = useState("");
  /** The caller who hung up is ringing back. */
  const [redial, setRedial] = useState<{ id: string; sec: number } | null>(null);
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
    // Restore saved choices after hydration (browser-only storage and URL).
    queueMicrotask(() => {
      const q = new URLSearchParams(window.location.search);
      const s = q.get("s");
      if (s && PICKS.some((p) => p.id === s)) setPick(s);
      const t = q.get("team") ?? localStorage.getItem("fr-team");
      if (t) setTeam(t.toUpperCase());
      setPlayer(localStorage.getItem("fr-player") ?? "");
    });
  }, []);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("c");
    if (daily || !id || !/^c[0-9a-f]{16}$/.test(id)) return;
    fetch(`/api/scenarios/${id}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((s) => s && setCustom({ id, title: s.title, name: s.caller.name, incident: s.incident }))
      .catch(() => {});
  }, [daily]);

  // After a call ends: did the caller hang up? If so they ring back in a few seconds.
  useEffect(() => {
    if (phase !== "ended" || !callId) return;
    let alive = true;
    let tries = 0;
    const check = async () => {
      const r = await fetch(`/api/calls/${callId}`, { cache: "no-store" }).catch(() => null);
      if (r?.ok) {
        const v = await r.json();
        if (v.callback) return alive && setRedial({ id: callId, sec: 6 });
        if (v.debrief) return;
      }
      if (alive && ++tries < 8) setTimeout(check, 1500);
    };
    check();
    return () => {
      alive = false;
    };
  }, [phase, callId]);

  useEffect(() => {
    if (!redial) return;
    if (redial.sec <= 0) {
      const id = redial.id;
      queueMicrotask(() => {
        setRedial(null);
        void answer({ callbackOf: id });
      });
      return;
    }
    const t = setTimeout(() => setRedial((r) => r && { ...r, sec: r.sec - 1 }), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [redial]);

  async function sendTyped() {
    const text = typed.trim();
    if (!text || !callId || sending) return;
    setSending(true);
    setTyped("");
    try {
      const res = await fetch(`/api/calls/${callId}/turn`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) });
      const data = await res.json();
      if (!res.ok && !data.end) throw new Error(data.error ?? "Couldn't send that");
      if (data.end || res.status === 409) setPhase("ended");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't send that");
    } finally {
      setSending(false);
    }
  }

  async function answer(opts: { callbackOf?: string } = {}) {
    if (daily || team) localStorage.setItem("fr-player", player);
    if (team) localStorage.setItem("fr-team", team);
    setPhase("connecting");
    setSeconds(0);
    try {
      if (!textMode) await navigator.mediaDevices.getUserMedia({ audio: true }).then((s) => s.getTracks().forEach((t) => t.stop()));
      const res = await fetch("/api/browser-call", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(daily ? { daily: true } : { scenario: pick, difficulty, custom: custom?.id }),
          ...(daily || team ? { player } : {}),
          ...(team ? { team } : {}),
          ...(textMode ? { text: true } : {}),
          ...(opts.callbackOf ? { callbackOf: opts.callbackOf } : {}),
          playerId: getPlayerId(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Couldn't start the call");
      if (data.text) {
        setCallId(data.callId);
        setPhase("live");
        return;
      }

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
    if (textMode && callId) void fetch(`/api/calls/${callId}/end`, { method: "POST" });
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
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Options">
          <button
            onClick={() => setTextMode((v) => !v)}
            aria-pressed={textMode}
            className={cn("flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition-colors", textMode ? "border-m-green bg-m-green/15 text-foreground" : "text-muted-foreground hover:bg-muted")}
          >
            <Keyboard className="size-3.5" /> Text-only mode (no microphone)
          </button>
          <input
            value={team}
            onChange={(e) => setTeam(e.target.value.toUpperCase())}
            maxLength={6}
            placeholder="Team code (optional)"
            aria-label="Team code"
            className="w-44 rounded-full border bg-background px-3 py-1 text-sm uppercase"
          />
          {team && !daily && (
            <input value={player} onChange={(e) => setPlayer(e.target.value)} maxLength={20} placeholder="Your nickname" aria-label="Nickname" className="w-40 rounded-full border bg-background px-3 py-1 text-sm" />
          )}
        </div>
        <div>
          <Button size="lg" className="h-12 gap-2 px-5 text-base" onClick={() => answer()} disabled={(daily || !!team) && player.trim().length < 2}>
            <span className="relative flex size-2.5">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary-foreground opacity-60" />
              <span className="relative inline-flex size-2.5 rounded-full bg-primary-foreground" />
            </span>
            {textMode ? <Keyboard /> : <Phone />} {daily ? "Take today's challenge" : textMode ? "Start a text-only call" : "Answer a call in your browser"}
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">{textMode ? "Type what you would say. The caller's replies appear on the board." : "Uses your microphone · about 2 minutes · works from any country."}</p>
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
                    {!textMode && (
                      <Button variant="outline" onClick={toggleMute}>
                        {muted ? <MicOff /> : <Mic />} {muted ? "Unmute" : "Mute"}
                      </Button>
                    )}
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
      {redial && (
        <Card className="border-m-red/50 bg-m-red/10">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 py-3">
            <span className="flex items-center gap-2 font-medium">
              <Phone className="size-4 animate-pulse text-m-red" /> The caller is ringing back in {redial.sec}s…
            </span>
            <span className="flex gap-2">
              <Button size="sm" onClick={() => setRedial((r) => r && { ...r, sec: 0 })}>Answer now</Button>
              <Button size="sm" variant="outline" onClick={() => setRedial(null)}>Decline</Button>
            </span>
          </CardContent>
        </Card>
      )}
      {textMode && phase === "live" && (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void sendTyped();
          }}
        >
          <input
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            maxLength={400}
            autoFocus
            aria-label="What you say to the caller"
            placeholder="911, what's the address of your emergency?"
            className="flex-1 rounded-md border bg-background px-3 py-2 text-base"
          />
          <Button type="submit" disabled={sending || !typed.trim()}>
            {sending ? <Loader2 className="animate-spin" /> : <Send />} Say it
          </Button>
        </form>
      )}
      {callId && <LiveCall key={callId} id={callId} />}
    </div>
  );
}
