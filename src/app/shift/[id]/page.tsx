import { Suspense } from "react";
import { ShiftView } from "./shift-view";

async function Shift({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ShiftView id={id} />;
}

export default function ShiftPage(props: PageProps<"/shift/[id]">) {
  return (
    <main className="number-plane flex flex-1 flex-col">
      <Suspense fallback={<p className="math m-auto text-muted-foreground">Starting your shift…</p>}>
        <Shift params={props.params} />
      </Suspense>
    </main>
  );
}
