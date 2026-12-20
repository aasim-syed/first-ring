"use client";

import { animate, motion, useMotionValue, useTransform } from "motion/react";
import { useEffect } from "react";
import { Award, Flame, Link2, Lightbulb, Medal, Trophy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Debrief as D } from "@/lib/db";
import { BADGES } from "@/lib/badges";

function Ring({ score }: { score: number }) {
  const v = useMotionValue(0);
  const text = useTransform(v, (x) => Math.round(x).toString());
  const R = 54;
  const C = 2 * Math.PI * R;
  const dash = useTransform(v, (x) => `${(x / 100) * C} ${C}`);
  useEffect(() => {
    const c = animate(v, score, { duration: 1.6, ease: "easeOut" });
    return () => c.stop();
  }, [score, v]);
  const color = score >= 75 ? "var(--m-green)" : score >= 50 ? "var(--m-yellow)" : "var(--m-red)";
  return (
    <svg viewBox="0 0 140 140" className="size-40">
      <circle cx="70" cy="70" r={R} stroke="var(--border)" strokeWidth="10" fill="none" />
      <motion.circle cx="70" cy="70" r={R} stroke={color} strokeWidth="10" fill="none" strokeLinecap="round" style={{ strokeDasharray: dash }} transform="rotate(-90 70 70)" />
      <motion.text x="70" y="78" textAnchor="middle" className="fill-foreground font-mono" fontSize="34" fontWeight="600">{text}</motion.text>
      <text x="70" y="98" textAnchor="middle" className="fill-muted-foreground" fontSize="10">/ 100</text>
    </svg>
  );
}

export function Debrief({ debrief, callerName, shareId }: { debrief: D; callerName: string; shareId?: string }) {
  async function copyLink() {
    const url = `${window.location.origin}/call/${shareId}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copied. Anyone with it can view this call's transcript and score.");
    } catch {
      toast.error(`Couldn't copy automatically. The link is ${url}`);
    }
  }
  async function publish() {
    const res = await fetch(`/api/calls/${shareId}/publish`, { method: "POST" });
    if (res.ok) toast.success("Added to Best calls. Anyone can now view this call's transcript.");
    else toast.error("Only finished browser calls can be added to Best calls.");
  }
  return (
    <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", damping: 20 }}>
      <Card className="border-m-blue/30 bg-card/90">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm font-medium tracking-widest text-muted-foreground uppercase">
            <Award className="size-4 text-m-yellow" /> Supervisor debrief · {callerName}
            {shareId && (
              <Button size="sm" variant="outline" className="ml-auto normal-case tracking-normal" onClick={copyLink}>
                <Link2 /> Copy share link
              </Button>
            )}
            {shareId && (
              <Button size="sm" variant="outline" className="normal-case tracking-normal" onClick={publish}>
                <Trophy /> Add to Best calls
              </Button>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-6 md:grid-cols-[auto_1fr_1fr] md:items-center">
          <div className="flex flex-col items-center gap-2">
            <Ring score={debrief.score} />
            <Badge className="bg-m-yellow/15 text-m-yellow">{debrief.rank}</Badge>
          </div>
          <div className="flex flex-col gap-2.5">
            {debrief.breakdown.map((b, i) => (
              <div key={b.label}>
                <div className="flex justify-between text-sm">
                  <span>{b.label}</span>
                  <span className="font-mono text-muted-foreground">{b.points}/{b.max} · {b.note}</span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                  <motion.div
                    className="h-full rounded-full bg-m-blue"
                    initial={{ width: 0 }}
                    animate={{ width: `${(b.points / b.max) * 100}%` }}
                    transition={{ delay: 0.2 + i * 0.12, duration: 0.7 }}
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="flex flex-col gap-4">
            <p className="math text-lg leading-relaxed">“{debrief.summary}”</p>
            <div className="flex gap-2 rounded-lg border border-m-yellow/30 bg-m-yellow/5 p-3 text-sm">
              <Lightbulb className="mt-0.5 size-4 shrink-0 text-m-yellow" />
              <span>{debrief.tip}</span>
            </div>
            {(debrief.badges?.length || debrief.streak) ? (
              <div className="flex flex-wrap items-center gap-1.5" aria-label="Earned on this call">
                {debrief.streak ? (
                  <span className="flex items-center gap-1 rounded-full border border-m-gold/50 bg-m-gold/10 px-2.5 py-1 text-xs">
                    <Flame className="size-3 text-m-gold" /> {debrief.streak}-day streak
                  </span>
                ) : null}
                {BADGES.filter((b) => debrief.badges?.includes(b.id)).map((b) => (
                  <span key={b.id} title={b.hint} className="flex items-center gap-1 rounded-full border border-m-yellow/50 bg-m-yellow/10 px-2.5 py-1 text-xs">
                    <Medal className="size-3 text-m-yellow" /> {b.label}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}
