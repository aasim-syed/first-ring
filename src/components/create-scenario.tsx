"use client";

// Scenario creator: describe a caller in plain English, get a playable, scoreable call.
import Link from "next/link";
import { useState } from "react";
import { Link2, Loader2, Phone, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getPlayerId } from "@/lib/player-client";
import type { Scenario } from "@/lib/scenarios";

const EXAMPLES = [
  "A teenager babysitting a toddler who swallowed a button battery. She's panicking, doesn't know the address because she's at the family's new house.",
  "A taxi driver whose passenger collapsed in the back seat. He's calm but doesn't speak much English and is lost on a ring road at night.",
  "A man at a gas station who watches a car crash into the pumps. He's shaking and smells fuel; the clerk has run off.",
];

export function CreateScenario() {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ id: string; scenario: Scenario } | null>(null);

  async function draft() {
    setBusy(true);
    try {
      const res = await fetch("/api/scenarios", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description: text, creatorId: getPlayerId() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Couldn't draft that caller");
      setResult(data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't draft that caller");
    } finally {
      setBusy(false);
    }
  }

  async function copy(id: string) {
    const url = `${window.location.origin}/practice?c=${id}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copied. Trainees can take this call without seeing the answers.");
    } catch {
      toast.error(`Couldn't copy automatically. The link is ${url}`);
    }
  }

  const s = result?.scenario;
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,420px)_1fr]">
      <div className="flex flex-col gap-3">
        <label htmlFor="desc" className="text-sm text-muted-foreground">
          Who is calling, what is happening, and what makes it hard for the dispatcher?
        </label>
        <textarea
          id="desc"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={800}
          rows={7}
          placeholder="e.g. An elderly woman whose husband fell from a ladder. She's calm but hard of hearing, and only knows the name of the farm."
          className="rounded-md border bg-background px-3 py-2 text-base"
        />
        <div className="flex flex-wrap gap-2">
          {EXAMPLES.map((ex, i) => (
            <button key={i} onClick={() => setText(ex)} className="rounded-full border px-3 py-1 text-left text-xs text-muted-foreground hover:bg-muted">
              Example {i + 1}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <Button size="lg" onClick={draft} disabled={busy || text.trim().length < 20}>
            {busy ? <Loader2 className="animate-spin" /> : <Sparkles />} {busy ? "Drafting…" : result ? "Draft again" : "Draft the caller"}
          </Button>
          <span className="text-xs text-muted-foreground">{text.length}/800</span>
        </div>
        <p className="text-xs text-muted-foreground">
          The AI drafts the facts, panic level, timed events and scoring. Everything is fictional, and phone numbers, emails and links are rejected.
        </p>
      </div>

      {s && result ? (
        <Card className="border-m-blue/30 bg-card/80">
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center gap-2 text-lg">
              {s.caller.name}, {s.caller.age}
              <Badge variant="secondary">{s.incident}</Badge>
              <Badge variant="outline">starts at panic {s.initialPanic}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 text-sm">
            <p className="math text-base">“{s.caller.opening}”</p>
            <p className="text-muted-foreground">{s.caller.persona}</p>
            <section>
              <h3 className="mb-1.5 text-xs font-medium tracking-widest text-muted-foreground uppercase">Facts the dispatcher must uncover</h3>
              <ul className="flex flex-col gap-1.5">
                {s.facts.map((f) => (
                  <li key={f.id} className="rounded-md border bg-background/60 px-3 py-2">
                    <span className="font-medium">{f.label}</span>{" "}
                    {f.critical && <Badge className="ml-1 bg-m-red/15 text-m-red">key</Badge>}{" "}
                    {f.volunteered && <Badge variant="outline" className="ml-1">says first</Badge>}
                    {f.maxPanic !== undefined && <Badge variant="outline" className="ml-1">gated at panic {f.maxPanic}</Badge>}
                    <p className="text-muted-foreground">“{f.value}”</p>
                  </li>
                ))}
              </ul>
            </section>
            <section>
              <h3 className="mb-1.5 text-xs font-medium tracking-widest text-muted-foreground uppercase">Instructions to give</h3>
              <ul className="list-inside list-disc text-muted-foreground">
                {s.instructions.map((i) => (
                  <li key={i.id}>{i.cue}</li>
                ))}
              </ul>
            </section>
            {s.events.length > 0 && (
              <section>
                <h3 className="mb-1.5 text-xs font-medium tracking-widest text-muted-foreground uppercase">Mid-call events</h3>
                <ul className="list-inside list-disc text-muted-foreground">
                  {s.events.map((e) => (
                    <li key={e.id}>
                      {e.atSec}s: {e.inject} ({e.panicDelta > 0 ? "+" : ""}{e.panicDelta} panic)
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <div className="flex flex-wrap gap-2 pt-1">
              <Button render={<Link href={`/practice?c=${result.id}`} />}>
                <Phone /> Take this call
              </Button>
              <Button variant="outline" onClick={() => copy(result.id)}>
                <Link2 /> Copy link for trainees
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card className="bg-card/50">
          <CardContent className="py-10 text-center text-muted-foreground">
            Your caller will appear here for review. Trainees only see the name and what they uncover, never the answers.
          </CardContent>
        </Card>
      )}
    </div>
  );
}
