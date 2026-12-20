import Link from "next/link";
import { BrowserCall } from "@/components/browser-call";
import { ProgressCard } from "@/components/progress-card";

export const metadata = { title: "Take a call · First Ring" };

export default function PracticePage() {
  return (
    <main className="number-plane flex flex-1 flex-col">
      <div className="mx-auto w-full max-w-[1400px] px-4 pt-6 sm:px-6">
        <div className="mb-6 flex items-center justify-between">
          <Link href="/" className="font-semibold tracking-tight">FIRST RING</Link>
          <span className="text-xs tracking-widest text-muted-foreground uppercase">Training simulation</span>
        </div>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">You&apos;re on the night shift.</h1>
        <p className="mt-2 mb-6 max-w-2xl text-muted-foreground">
          When you answer, start with <span className="math text-foreground">“911, what&apos;s the address of your emergency?”</span>{" "}
          Find the location, work out what&apos;s happening, ask about hazards, and talk the caller through what to do.
        </p>
        <div className="mb-5">
          <ProgressCard />
        </div>
        <BrowserCall />
      </div>
    </main>
  );
}
