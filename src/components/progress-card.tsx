"use client";

// Streak + badge shelf for the anonymous per-browser player.
import { useEffect, useState } from "react";
import Link from "next/link";
import { Flame, Lock, Medal, Target } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { BADGES } from "@/lib/badges";
import { getPlayerId } from "@/lib/player-client";
import { cn } from "cn";

type Me = {
  streak: { current: number; longest: number; playedToday: boolean };
  calls: number;
  best: number;
  badges: string[];
  coach: { weak: { label: string; pct: number }; next: { id: string; name: string; reason: string } | null } | null;
};

export function ProgressCard() {
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/me", { headers: { "x-player-id": getPlayerId() }, cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => alive && d && setMe(d))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  if (!me) return null;
  const earned = new Set(me.badges);
  return (
    <Card className="bg-card/70">
      <CardContent className="flex flex-col gap-3 py-4">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
          <span className="flex items-center gap-1.5 font-medium">
            <Flame className={cn("size-4", me.streak.current > 0 ? "text-m-gold" : "text-muted-foreground")} />
            {me.streak.current}-day streak
            {me.streak.current > 0 && !me.streak.playedToday && (
              <span className="font-normal text-muted-foreground">· take a call today to keep it</span>
            )}
          </span>
          <span className="text-muted-foreground">Longest {me.streak.longest}</span>
          <span className="text-muted-foreground">{me.calls} calls</span>
          {me.calls > 0 && <span className="text-muted-foreground">Best {me.best}</span>}
          <span className="ml-auto text-xs text-muted-foreground">
            {earned.size}/{BADGES.length} badges
          </span>
        </div>
        {me.coach?.next && (
          <p className="flex flex-wrap items-center gap-2 rounded-md border border-m-blue/40 bg-m-blue/10 px-3 py-2 text-sm">
            <Target className="size-4 text-m-blue" />
            <span>
              Your weakest skill is <span className="font-medium">{me.coach.weak.label.toLowerCase()}</span> ({me.coach.weak.pct}%). Try{" "}
              <Link href={`/practice?s=${me.coach.next.id}`} className="font-medium underline underline-offset-2">{me.coach.next.name}</Link>:{" "}
              {me.coach.next.reason}.
            </span>
          </p>
        )}
        <details>
          <summary className="cursor-pointer text-sm text-muted-foreground">Show badges</summary>
          <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Badges">
          {BADGES.map((b) => {
            const has = earned.has(b.id);
            return (
              <li
                key={b.id}
                title={`${b.label}: ${b.hint}`}
                className={cn(
                  "flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs",
                  has ? "border-m-yellow/50 bg-m-yellow/10 text-foreground" : "text-muted-foreground/60",
                )}
              >
                {has ? <Medal className="size-3 text-m-yellow" /> : <Lock className="size-3" />}
                {b.label}
              </li>
            );
          })}
        </ul>
        </details>
      </CardContent>
    </Card>
  );
}
