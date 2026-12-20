// Voice-aware panic: HOW the dispatcher speaks (loud, rushed), not only the words.
// Twilio Media Streams forks the dispatcher's audio (8 kHz mu-law) to /api/media,
// which turns it into small loudness buckets. Pure functions here, so they're testable.

export type VoiceCue = "loud" | "fast" | null;

/** One 250 ms slice of the dispatcher's audio: loudness in dBFS (RMS). */
export type Bucket = { t: number; db: number };

export const BUCKET_MS = 250;
export const VOICED_DB = -42; // below this a bucket is line noise / silence
export const KEEP_BUCKETS = 80; // 20 s of history is plenty for one utterance

/** ITU G.711 mu-law byte -> 16-bit linear sample. */
export function mulawToLinear(byte: number): number {
  const u = ~byte & 0xff;
  const sign = u & 0x80;
  const exponent = (u >> 4) & 0x07;
  const mantissa = u & 0x0f;
  const sample = (((mantissa << 3) + 0x84) << exponent) - 0x84;
  return sign ? -sample : sample;
}

/** RMS loudness of a mu-law frame in dBFS (0 = full scale, about -90 = silence). */
export function frameDb(frame: ArrayLike<number>): number {
  if (!frame.length) return -90;
  let sum = 0;
  for (let i = 0; i < frame.length; i++) {
    const v = mulawToLinear(frame[i]) / 32768;
    sum += v * v;
  }
  const rms = Math.sqrt(sum / frame.length);
  return rms > 0 ? Math.max(-90, 20 * Math.log10(rms)) : -90;
}

/** Loudness of the voiced part of a window, and how long the person actually spoke. */
export function summarize(buckets: Bucket[], fromMs: number, toMs: number): { voicedMs: number; loudDb: number } | null {
  const voiced = buckets.filter((b) => b.t >= fromMs && b.t <= toMs && b.db > VOICED_DB);
  if (!voiced.length) return null;
  // Energy-average (not dB-average) so a loud burst counts for what it is.
  const mean = voiced.reduce((a, b) => a + 10 ** (b.db / 10), 0) / voiced.length;
  return { voicedMs: voiced.length * BUCKET_MS, loudDb: 10 * Math.log10(mean) };
}

export type VoiceBase = { db: number; n: number };

/**
 * Compares this utterance with how THIS dispatcher normally sounds (microphones differ wildly),
 * so shouting is "much louder than usual" rather than "above a fixed number".
 * Returns the cue and the updated baseline.
 */
export function voiceCue(
  words: number,
  stats: { voicedMs: number; loudDb: number } | null,
  base?: VoiceBase,
): { cue: VoiceCue; base: VoiceBase | undefined } {
  if (!stats || stats.voicedMs < 800) return { cue: null, base };
  const wps = words / (stats.voicedMs / 1000);
  const fast = words >= 6 && wps >= 3.8;
  const known = base && base.n >= 2;
  const loud = known ? stats.loudDb > base.db + 8 : stats.loudDb > -12;
  // Only learn the baseline from ordinary speech, or one shout would reset "normal".
  const next: VoiceBase = loud ? (base ?? { db: stats.loudDb, n: 0 }) : { db: base ? base.db * 0.7 + stats.loudDb * 0.3 : stats.loudDb, n: (base?.n ?? 0) + 1 };
  return { cue: loud ? "loud" : fast ? "fast" : null, base: next };
}

export const VOICE_DELTA: Record<Exclude<VoiceCue, null>, number> = { loud: 6, fast: 4 };
