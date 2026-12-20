// Synthesises the short ambience clips in public/sfx (needs ffmpeg). Run: node scripts/sfx.mjs
import { spawnSync } from "node:child_process";

const clips = {
  siren: ["aevalsrc=0.35*sin(2*PI*t*(850+350*sin(2*PI*0.45*t))):s=16000:d=3"],
  alarm: ["aevalsrc=0.45*sin(2*PI*3100*t)*gt(sin(2*PI*2.2*t)\\,0):s=16000:d=3"],
  crackle: ["anoisesrc=c=white:r=16000:d=3:a=0.5", "highpass=f=1800,tremolo=f=13:d=1,volume=0.5"],
  wind: ["anoisesrc=c=pink:r=16000:d=3:a=0.6", "lowpass=f=450,tremolo=f=0.4:d=0.6,volume=1.2"],
  murmur: ["anoisesrc=c=brown:r=16000:d=3:a=0.5", "lowpass=f=900,tremolo=f=3:d=0.4,volume=0.8"],
  sizzle: ["anoisesrc=c=white:r=16000:d=3:a=0.3", "highpass=f=3500,tremolo=f=7:d=0.7,volume=0.5"],
};

for (const [name, [src, filter]] of Object.entries(clips)) {
  const args = ["-v", "error", "-y", "-f", "lavfi", "-i", src, ...(filter ? ["-af", filter] : []), "-ac", "1", "-ar", "16000", "-b:a", "32k", `public/sfx/${name}.mp3`];
  const r = spawnSync("ffmpeg", args, { stdio: "inherit" });
  if (r.status !== 0) process.exit(r.status ?? 1);
  console.log("✓", name);
}
