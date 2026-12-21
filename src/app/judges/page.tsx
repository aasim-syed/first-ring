import Link from "next/link";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Judges' quick start · First Ring" };

const MAP: [string, string, string][] = [
  ["Technological Implementation", "Interrupt the caller mid-sentence: barge-in stops them. Open the board: live panic curve and reply latency.", "/status"],
  ["Design", "Go silent for 10 seconds (the caller asks \"are you there?\"), or say nothing useful and watch them react. Errors stay in character.", "/practice"],
  ["Potential Impact", "Trainers get a team dashboard with each trainee's weakest skill, and can write their own scenario in plain English.", "/trainer"],
  ["Innovation", "Rush the caller, then repeat calmly. Panic follows how you speak, and facts only unlock when you ask for them.", "/practice"],
  ["Presentation", "The 2:43 demo video starts on a live call. A silent replay needs no microphone.", "/call/demo"],
];

export default function Judges() {
  const phone = process.env.NEXT_PUBLIC_TWILIO_PHONE_DISPLAY;
  return (
    <main className="number-plane flex flex-1 flex-col">
      <div className="mx-auto w-full max-w-3xl px-4 pt-6 pb-16 sm:px-6">
        <div className="mb-6 flex items-center justify-between">
          <Link href="/" className="font-semibold tracking-tight">FIRST RING</Link>
          <span className="text-xs tracking-widest text-muted-foreground uppercase">Training simulation</span>
        </div>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Judges: test it in 90 seconds</h1>
        <p className="mt-2 mb-6 text-muted-foreground">
          You are the 911 dispatcher. An AI caller is in crisis. No login, no setup.
        </p>

        <ol className="mb-6 list-decimal space-y-2 pl-5">
          <li>
            Take the call in your browser (allow the microphone), {phone ? <>or call <span className="font-mono">{phone}</span></> : "or call our number"}.
          </li>
          <li>When the caller connects, say: <span className="math">&ldquo;911, what&apos;s the address of your emergency?&rdquo;</span></li>
          <li><strong>Try it rushed first:</strong> fire off two questions at once and talk over them. Watch panic climb.</li>
          <li><strong>Then calm:</strong> one short question at a time. Panic drops and the address comes out.</li>
          <li>Hang up. The AI supervisor scores the call and gives coaching.</li>
        </ol>

        <div className="mb-8 flex flex-wrap gap-3">
          <Button size="lg" render={<Link href="/practice" />}>Take a call in the browser</Button>
          <Button size="lg" variant="outline" render={<Link href="/call/demo" />}>Silent replay (no mic)</Button>
        </div>

        <h2 className="mb-3 text-xl font-semibold">Where to see each judging criterion</h2>
        <ul className="mb-8 grid gap-2">
          {MAP.map(([k, v, href]) => (
            <li key={k} className="rounded-lg border bg-card/80 px-4 py-3">
              <Link href={href} className="font-medium underline-offset-2 hover:underline">{k}</Link>
              <p className="text-sm text-muted-foreground">{v}</p>
            </li>
          ))}
        </ul>

        <h2 className="mb-2 text-xl font-semibold">What is real</h2>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          <li>Every call runs on Twilio ConversationRelay (phone) or the Twilio Voice SDK (browser). The AI caller is a live LLM.</li>
          <li>Facts, panic and scoring are deterministic rules; the model only performs the caller and never sees facts you haven&apos;t earned.</li>
          <li>Experimental extras (ambient sound, talk-over, voice-aware panic, auto language) are off by default.</li>
          <li>Training simulation only. If you say you have a real emergency, the call stops and tells you to dial your local emergency number.</li>
          <li>Code and tests: <a className="underline" href="https://github.com/aasim-syed/first-ring">github.com/aasim-syed/first-ring</a> (MIT). Live numbers: <Link className="underline" href="/status">/status</Link>.</li>
        </ul>
      </div>
    </main>
  );
}
