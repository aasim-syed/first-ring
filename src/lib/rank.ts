export function rankFor(score: number): string {
  if (score >= 90) return "Legend";
  if (score >= 75) return "Senior Dispatcher";
  if (score >= 60) return "Dispatcher";
  if (score >= 40) return "Probationary";
  return "Rookie";
}
