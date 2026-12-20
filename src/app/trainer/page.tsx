import Link from "next/link";
import { CreateTeam } from "@/components/create-team";

export const metadata = { title: "Trainer dashboard · First Ring" };

export default function TrainerPage() {
  return (
    <main className="number-plane flex flex-1 flex-col">
      <div className="mx-auto w-full max-w-[1400px] px-4 pt-6 pb-16 sm:px-6">
        <div className="mb-6 flex items-center justify-between">
          <Link href="/" className="font-semibold tracking-tight">FIRST RING</Link>
          <span className="text-xs tracking-widest text-muted-foreground uppercase">Trainer tools</span>
        </div>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">See how your trainees are doing.</h1>
        <p className="mt-2 mb-8 max-w-2xl text-muted-foreground">
          Create a team, share the code, and watch every trainee&apos;s scores, trend and weakest skill in one place. Pair it with{" "}
          <Link href="/create" className="underline underline-offset-2">your own callers</Link> to build a full training programme.
        </p>
        <CreateTeam />
      </div>
    </main>
  );
}
