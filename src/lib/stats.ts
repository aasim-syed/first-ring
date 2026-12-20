/** Median and p95 of per-turn latencies (ms). Returns null when there is no data. */
export function latencyStats(values: (number | null | undefined)[]) {
  const v = values.filter((x): x is number => typeof x === "number" && x > 0).sort((a, b) => a - b);
  if (!v.length) return null;
  const at = (q: number) => v[Math.min(v.length - 1, Math.ceil(q * v.length) - 1)];
  return { count: v.length, median: at(0.5), p95: at(0.95) };
}
