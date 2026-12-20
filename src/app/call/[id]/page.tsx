import { Suspense } from "react";
import { LiveCall } from "./live-call";

// Shared debrief links are for people who were given them, not for search engines.
export const metadata = { title: "Call debrief · First Ring", robots: { index: false, follow: false } };

async function Board({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <LiveCall id={id} />;
}

export default function CallPage(props: PageProps<"/call/[id]">) {
  return (
    <main className="number-plane flex flex-1 flex-col">
      <Suspense fallback={<p className="math m-auto text-muted-foreground">Patching you into the dispatch board…</p>}>
        <Board params={props.params} />
      </Suspense>
    </main>
  );
}
