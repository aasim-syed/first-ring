import Link from "next/link";
import { CreateScenario } from "@/components/create-scenario";

export const metadata = { title: "Create a caller · First Ring" };

export default function CreatePage() {
  return (
    <main className="number-plane flex flex-1 flex-col">
      <div className="mx-auto w-full max-w-[1400px] px-4 pt-6 pb-16 sm:px-6">
        <div className="mb-6 flex items-center justify-between">
          <Link href="/" className="font-semibold tracking-tight">FIRST RING</Link>
          <span className="text-xs tracking-widest text-muted-foreground uppercase">Trainer tools</span>
        </div>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Write your own caller.</h1>
        <p className="mt-2 mb-8 max-w-2xl text-muted-foreground">
          Describe an emergency in plain English. First Ring drafts a complete scenario (the facts, how the caller panics,
          what goes wrong mid-call, and how it&apos;s scored), then you share a link and trainees take the call.
        </p>
        <CreateScenario />
      </div>
    </main>
  );
}
