"use client";

import Link from "next/link";
import { useState } from "react";
import { Copy, Loader2, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export function CreateTeam() {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<{ code: string; adminToken: string } | null>(null);

  async function create() {
    setBusy(true);
    try {
      const res = await fetch("/api/trainer", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Couldn't create the team");
      setMade(data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't create the team");
    } finally {
      setBusy(false);
    }
  }

  async function copy(text: string, what: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${what} copied.`);
    } catch {
      toast.error(`Couldn't copy automatically: ${text}`);
    }
  }

  if (made) {
    const origin = typeof window === "undefined" ? "" : window.location.origin;
    const join = `${origin}/practice?team=${made.code}`;
    const dash = `${origin}/trainer/${made.adminToken}`;
    return (
      <Card className="max-w-2xl border-m-blue/30 bg-card/80">
        <CardContent className="flex flex-col gap-4 py-5 text-sm">
          <div>
            <p className="text-xs tracking-widest text-muted-foreground uppercase">Team code for trainees</p>
            <p className="font-mono text-3xl tracking-widest">{made.code}</p>
            <Button size="sm" variant="outline" className="mt-2" onClick={() => copy(join, "Join link")}><Copy /> Copy join link</Button>
          </div>
          <div>
            <p className="text-xs tracking-widest text-muted-foreground uppercase">Your private dashboard</p>
            <p className="text-muted-foreground">Anyone with this link can see your trainees&apos; scores. Bookmark it; we can&apos;t recover it.</p>
            <div className="mt-2 flex gap-2">
              <Button size="sm" render={<Link href={dash} />}><Users /> Open dashboard</Button>
              <Button size="sm" variant="outline" onClick={() => copy(dash, "Dashboard link")}><Copy /> Copy link</Button>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="flex max-w-md flex-col gap-3">
      <label htmlFor="team" className="text-sm text-muted-foreground">Team name</label>
      <input id="team" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="e.g. Night shift cohort 7" className="rounded-md border bg-background px-3 py-2 text-base" />
      <div>
        <Button size="lg" onClick={create} disabled={busy || name.trim().length < 2}>
          {busy ? <Loader2 className="animate-spin" /> : <Users />} Create team
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">Trainees join with a nickname and the team code. Only nicknames and scores are shared with you.</p>
    </div>
  );
}
