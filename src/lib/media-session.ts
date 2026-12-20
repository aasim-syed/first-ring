// Twilio Media Streams socket: receives a COPY of the dispatcher's audio (8 kHz mu-law)
// and turns it into loudness buckets the relay can read. No audio is stored, only dB numbers.
// Messages: connected | start {customParameters} | media {payload} | stop
import { saveVoice } from "./db";
import { BUCKET_MS, KEEP_BUCKETS, frameDb, type Bucket } from "./voice-energy";
import { verifyCallId } from "./twilio";
import type { Socket } from "./relay-session";

const FRAMES_PER_BUCKET = BUCKET_MS / 20; // Twilio sends 20 ms frames

export function handleMediaSocket(ws: Socket) {
  let callId: string | null = null;
  let buckets: Bucket[] = [];
  let acc = 0; // sum of linear power over the frames in this bucket
  let frames = 0;
  let sinceFlush = 0;
  let writing: Promise<void> = Promise.resolve();

  ws.on("message", (raw) => {
    let msg: { event?: string; start?: { customParameters?: Record<string, string> }; media?: { payload?: string } };
    try {
      msg = JSON.parse(String(raw));
    } catch {
      return;
    }
    if (msg.event === "start") {
      const p = msg.start?.customParameters ?? {};
      if (!p.callId || !verifyCallId(p.callId, p.sig)) return ws.close();
      callId = p.callId;
      return;
    }
    if (msg.event !== "media" || !callId || !msg.media?.payload) return;

    const frame = Buffer.from(msg.media.payload, "base64");
    acc += 10 ** (frameDb(frame) / 10);
    if (++frames < FRAMES_PER_BUCKET) return;

    buckets.push({ t: Date.now(), db: 10 * Math.log10(acc / frames) });
    if (buckets.length > KEEP_BUCKETS) buckets = buckets.slice(-KEEP_BUCKETS);
    acc = 0;
    frames = 0;
    // Write about once a second; the relay reads this when the dispatcher finishes a sentence.
    if (++sinceFlush >= 1000 / BUCKET_MS) {
      sinceFlush = 0;
      const id = callId;
      const snapshot = buckets.map((b) => ({ t: b.t, db: Math.round(b.db * 10) / 10 }));
      writing = writing.then(() => saveVoice(id, snapshot)).catch((e) => console.error("saveVoice", e));
    }
  });

  ws.on("close", () => {});
}
