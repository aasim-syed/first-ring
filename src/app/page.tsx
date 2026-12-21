import Link from "next/link";
import { ArrowRight, Baby, Brain, Car, Flame, HeartPulse, Keyboard, Phone, Radio, ShieldAlert, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { WaveField } from "@/components/three/lazy";
import { StartShift } from "@/components/start-shift";
import { LiveCalls } from "@/components/live-calls";
import { SCENARIOS } from "@/lib/scenarios";

const ICON: Record<string, React.ReactNode> = {
  frank: <HeartPulse className="size-5 text-m-red" />,
  harold: <Flame className="size-5 text-m-gold" />,
  jess: <Car className="size-5 text-m-blue" />,
  maya: <Baby className="size-5 text-m-yellow" />,
  dana: <ShieldAlert className="size-5 text-m-red" />,
  tariq: <Brain className="size-5 text-m-blue" />,
  noor: <Keyboard className="size-5 text-m-yellow" />,
};

export default function Home() {
  const phone = process.env.NEXT_PUBLIC_TWILIO_PHONE_DISPLAY;
  return (
    <main className="relative flex-1 overflow-hidden">
      <div className="number-plane pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]" />

      {/* Nav */}
      <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
        <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
          <span className="relative flex size-2.5">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-m-red opacity-75" />
            <span className="relative inline-flex size-2.5 rounded-full bg-m-red" />
          </span>
          FIRST RING
        </Link>
        <nav className="flex items-center gap-1">
          <Button variant="ghost" size="sm" render={<Link href="/call/demo" />}>Watch a demo call</Button>
          <Button variant="ghost" size="sm" render={<Link href="/judges" />}>Judges</Button>
          <Button variant="ghost" size="sm" render={<Link href="/trainer" />}>For trainers</Button>
          <Button variant="ghost" size="sm" render={<a href="https://github.com/aasim-syed/first-ring" target="_blank" rel="noreferrer" />}>GitHub</Button>
        </nav>
      </header>

      {/* Hero */}
      <section className="relative z-10 mx-auto grid max-w-6xl items-center gap-8 px-4 pt-6 pb-16 sm:px-6 lg:grid-cols-2 lg:pt-12">
        <div>
          <Badge variant="outline" className="mb-5 gap-1.5 border-m-red/40 text-m-red">
            <Radio className="size-3" /> Training simulation · Twilio Voice AI
          </Badge>
          <h1 className="text-4xl leading-[1.05] font-semibold tracking-tight sm:text-6xl">
            The call you train for{" "}
            <span className="math font-normal text-m-yellow">before</span> it&apos;s real.
          </h1>
          <p className="mt-5 max-w-xl text-lg text-muted-foreground">
            Start a shift and your phone rings. On the line: an AI caller in crisis whose panic reacts to{" "}
            <em className="math text-foreground">how</em> you speak. Stay calm, get the address, give instructions. An AI
            supervisor grades every call.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Button size="lg" className="h-12 gap-2 px-5 text-base" render={<Link href="/practice" />}>
              <span className="relative flex size-2.5">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary-foreground opacity-60" />
                <span className="relative inline-flex size-2.5 rounded-full bg-primary-foreground" />
              </span>
              <Phone /> Take a call now
            </Button>
            <Button size="lg" variant="outline" className="h-12 px-5 text-base" render={<Link href="/call/demo" />}>
              Watch a demo call
            </Button>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">Right in your browser with your mic. No phone needed, works from any country.</p>
          <div className="mt-8 border-t pt-6">
            <p className="mb-3 text-sm text-muted-foreground">Or have us ring your phone for a full shift:</p>
            <StartShift />
          </div>
          <div className="mt-4 rounded-lg border bg-card/60 p-3 text-sm text-muted-foreground">
            <p className="flex items-center gap-2">
              <Phone className="size-4 shrink-0" />
              {phone ? (
                <span>Or call <span className="font-mono text-base text-foreground">{phone}</span> and answer as the dispatcher.</span>
              ) : (
                <span>Or call our number and answer as the dispatcher.</span>
              )}
            </p>
            <p className="mt-1 pl-6 text-xs">
              Calling from outside the US, or it doesn&apos;t ring? Use{" "}
              <Link href="/practice" className="underline underline-offset-2">Take a call now</Link> instead.
            </p>
          </div>
        </div>

        <div className="relative aspect-[4/3] w-full">
          <WaveField intensity={0.55} className="absolute inset-0" />
        </div>
      </section>

      {/* How it works */}
      <section className="relative z-10 mx-auto max-w-6xl px-4 pb-16 sm:px-6">
        <h2 className="mb-6 text-sm font-medium tracking-widest text-muted-foreground uppercase">How a shift works</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { n: "01", title: "Your phone rings", body: "A real call to your real phone. Answer: “911, what's the address of your emergency?”" },
            { n: "02", title: "Work the call", body: "Callers only give facts when you ask the right way. Rush them and they fall apart. Calm them and they focus." },
            { n: "03", title: "Get your debrief", body: "Hang up and your score arrives by text, with a full breakdown on the live dispatch board." },
          ].map((s) => (
            <Card key={s.n} className="bg-card/60 backdrop-blur">
              <CardHeader>
                <span className="math text-3xl text-m-blue">{s.n}</span>
                <CardTitle className="text-lg">{s.title}</CardTitle>
                <CardDescription>{s.body}</CardDescription>
              </CardHeader>
            </Card>
          ))}
        </div>
      </section>

      {/* Callers */}
      <section className="relative z-10 mx-auto max-w-6xl px-4 pb-16 sm:px-6">
        <h2 className="mb-6 text-sm font-medium tracking-widest text-muted-foreground uppercase">Tonight&apos;s callers</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {SCENARIOS.map((s) => (
            <Card key={s.id} className="group bg-card/60 transition-colors hover:border-m-blue/40">
              <CardHeader>
                <div className="flex items-center justify-between">
                  {ICON[s.id]}
                  <Badge variant="secondary">{s.incident}</Badge>
                </div>
                <CardTitle className="mt-3">{s.caller.name}, {s.caller.age}</CardTitle>
                <CardDescription className="math text-base text-foreground/80">“{s.caller.opening}”</CardDescription>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">
                {s.facts.filter((f) => f.critical).length} key facts · {s.instructions.length} instructions
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section className="relative z-10 mx-auto grid max-w-6xl gap-4 px-4 pb-20 sm:px-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <LiveCalls />
        </div>
        <Card className="bg-card/60">
          <CardHeader>
            <ShieldCheck className="size-5 text-m-green" />
            <CardTitle className="mt-2">Built responsibly</CardTitle>
            <CardDescription>
              Every call opens with a training disclaimer. If someone reports a real emergency, the character drops
              immediately and tells them to hang up and call their local emergency number.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" size="sm" render={<Link href="/call/demo" />}>
              See a call replay <ArrowRight />
            </Button>
          </CardContent>
        </Card>
      </section>

      <footer className="relative z-10 border-t py-6 text-center text-xs text-muted-foreground">
        <nav className="mb-3 flex flex-wrap justify-center gap-x-4 gap-y-1">
          <Link href="/daily" className="hover:text-foreground">Daily challenge</Link>
          <Link href="/create" className="hover:text-foreground">Create a caller</Link>
          <Link href="/best" className="hover:text-foreground">Best calls</Link>
          <Link href="/trainer" className="hover:text-foreground">For trainers</Link>
        </nav>
        First Ring is a training simulation and is not connected to any emergency service. Built with Twilio ConversationRelay, Groq, Neon and Vercel.
      </footer>
    </main>
  );
}
