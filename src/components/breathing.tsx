// A paced-breathing circle: something slow to follow before the phone rings.
export function Breathing() {
  return (
    <div className="flex flex-col items-center gap-6 py-6">
      <div className="relative flex size-56 items-center justify-center sm:size-80" aria-hidden>
        <span className="breathe absolute inset-0 rounded-full bg-[#cfe3ec]/50" />
        <span className="breathe absolute inset-8 rounded-full bg-[#cfe3ec]/80" />
        <span className="breathe absolute inset-16 rounded-full bg-[#d5e7dd]" />
        <span className="breathe-in-label math absolute text-2xl">Breathe in</span>
        <span className="breathe-out-label math absolute text-2xl">Breathe out</span>
      </div>
      <p className="text-sm text-muted-foreground">Take one slow breath before you answer.</p>
    </div>
  );
}
