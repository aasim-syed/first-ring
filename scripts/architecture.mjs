// Generates docs/architecture.svg (AWS-style architecture diagram).
// Run: node scripts/architecture.mjs
import fs from "node:fs";

const W = 1800, H = 1130;
const C = {
  ink: "#232F3E", sub: "#5A6B7B", line: "#3B4A5A", bg: "#FFFFFF",
  twilio: "#F22F46", vercel: "#111111", groq: "#F55036", neon: "#00A37A", users: "#2E73B8", engine: "#7A4FD6",
};
const out = [];
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function group(x, y, w, h, label, color, tag) {
  out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="${color}0A" stroke="${color}" stroke-width="2" stroke-dasharray="${tag === "dash" ? "7 6" : "0"}"/>`);
  out.push(`<rect x="${x}" y="${y}" width="${Math.min(w, label.length * 9.2 + 36)}" height="32" rx="14" fill="${color}"/>`);
  out.push(`<rect x="${x}" y="${y + 16}" width="${Math.min(w, label.length * 9.2 + 36)}" height="16" fill="${color}"/>`);
  out.push(`<text x="${x + 16}" y="${y + 21}" font-size="15" font-weight="700" fill="#fff">${esc(label)}</text>`);
}

const ICONS = {
  phone: `<path d="M-9-11h6l3 7-4 3a14 14 0 0 0 8 8l3-4 7 3v6a3 3 0 0 1-3 3A20 20 0 0 1-12-8a3 3 0 0 1 3-3z" fill="none" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/>`,
  browser: `<rect x="-13" y="-10" width="26" height="20" rx="3" fill="none" stroke="#fff" stroke-width="2.2"/><line x1="-13" y1="-4" x2="13" y2="-4" stroke="#fff" stroke-width="2"/><circle cx="-9" cy="-7" r="1.2" fill="#fff"/><circle cx="-5" cy="-7" r="1.2" fill="#fff"/>`,
  wave: `<path d="M-13 0h4l3-8 4 16 4-12 3 6h8" fill="none" stroke="#fff" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>`,
  hook: `<circle cx="-6" cy="6" r="4" fill="none" stroke="#fff" stroke-width="2.2"/><circle cx="7" cy="6" r="4" fill="none" stroke="#fff" stroke-width="2.2"/><circle cx="0" cy="-7" r="4" fill="none" stroke="#fff" stroke-width="2.2"/><path d="M-2-3l-3 6M2-3l3 6M-2 6h5" stroke="#fff" stroke-width="2"/>`,
  sms: `<path d="M-13-9h26v15H-3l-6 6v-6h-4z" fill="none" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/>`,
  socket: `<path d="M-12-4h18M2-9l6 5-6 5M12 5H-6M-2 0l-6 5 6 5" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`,
  gear: `<circle r="5" fill="none" stroke="#fff" stroke-width="2.2"/><path d="M0-13v4M0 9v4M-13 0h4M9 0h4M-9-9l3 3M6 6l3 3M-9 9l3-3M6-6l3-3" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>`,
  key: `<circle cx="-5" cy="0" r="5" fill="none" stroke="#fff" stroke-width="2.2"/><path d="M0 0h13M9 0v5M5 0v4" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>`,
  chart: `<path d="M-12 10V-11M-12 10h24" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/><path d="M-9 -6c5 0 6 10 11 10s5-8 9-8" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>`,
  spark: `<path d="M0-13l3 9 9 4-9 4-3 9-3-9-9-4 9-4z" fill="none" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/>`,
  db: `<ellipse cx="0" cy="-8" rx="11" ry="4" fill="none" stroke="#fff" stroke-width="2.2"/><path d="M-11-8v16c0 2.2 4.9 4 11 4s11-1.8 11-4V-8M-11 0c0 2.2 4.9 4 11 4s11-1.8 11-4" fill="none" stroke="#fff" stroke-width="2.2"/>`,
  user: `<circle cx="0" cy="-5" r="5" fill="none" stroke="#fff" stroke-width="2.2"/><path d="M-10 12c0-6 4.5-9 10-9s10 3 10 9" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>`,
};

function node(x, y, w, h, icon, color, title, subs = []) {
  out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="#fff" stroke="#D5DBE1" stroke-width="1.5" filter="url(#sh)"/>`);
  const ix = x + 16, iy = y + h / 2 - 24;
  out.push(`<rect x="${ix}" y="${iy}" width="48" height="48" rx="9" fill="${color}"/>`);
  out.push(`<g transform="translate(${ix + 24} ${iy + 24})">${ICONS[icon]}</g>`);
  const tx = ix + 64;
  const lines = [title, ...subs];
  const start = y + h / 2 - (lines.length - 1) * 10 + 5;
  out.push(`<text x="${tx}" y="${start}" font-size="16" font-weight="700" fill="${C.ink}">${esc(title)}</text>`);
  subs.forEach((s, i) => out.push(`<text x="${tx}" y="${start + 21 * (i + 1)}" font-size="13" fill="${C.sub}">${esc(s)}</text>`));
}

function chip(x, y, w, text, color) {
  out.push(`<rect x="${x}" y="${y}" width="${w}" height="30" rx="15" fill="${color}14" stroke="${color}55"/>`);
  out.push(`<text x="${x + w / 2}" y="${y + 20}" font-size="13" font-weight="600" text-anchor="middle" fill="${C.ink}">${esc(text)}</text>`);
}

// Orthogonal connector through points [[x,y],...] with rounded corners.
function wire(pts, { n, at, both = false } = {}) {
  const r = 12;
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x, y] = pts[i];
    if (i < pts.length - 1) {
      const [px, py] = pts[i - 1], [nx, ny] = pts[i + 1];
      const ax = x - Math.sign(x - px) * r, ay = y - Math.sign(y - py) * r;
      const bx = x + Math.sign(nx - x) * r, by = y + Math.sign(ny - y) * r;
      d += ` L${ax} ${ay} Q${x} ${y} ${bx} ${by}`;
    } else d += ` L${x} ${y}`;
  }
  out.push(`<path d="${d}" fill="none" stroke="${C.line}" stroke-width="2.2" stroke-linejoin="round" marker-end="url(#ah)" ${both ? 'marker-start="url(#ahs)"' : ""}/>`);
  if (n !== undefined) {
    const [lx, ly] = at;
    out.push(`<circle cx="${lx}" cy="${ly}" r="14" fill="${C.ink}" stroke="#fff" stroke-width="3"/><text x="${lx}" y="${ly + 5}" font-size="14" font-weight="700" text-anchor="middle" fill="#fff">${n}</text>`);
  }
}

// ---------- Title ----------
out.push(`<text x="40" y="58" font-size="30" font-weight="800" fill="${C.ink}">First Ring: architecture</text>`);
out.push(`<text x="40" y="86" font-size="15" fill="${C.sub}">AI callers in crisis over a live call · the engine owns the truth, the LLM owns the acting</text>`);

// ---------- Groups ----------
group(40, 120, 240, 820, "Users", C.users);
group(320, 120, 400, 820, "Twilio", C.twilio);
group(780, 120, 560, 820, "Vercel · Next.js 16 (Fluid Compute)", C.vercel);
group(1400, 120, 360, 470, "Groq LLM", C.groq);
group(1400, 630, 360, 310, "Neon", C.neon);

// ---------- Users ----------
node(56, 190, 208, 120, "phone", C.users, "Phone call", ["Trainee / judge", "dials or gets rung"]);
node(56, 495, 208, 120, "browser", C.users, "Browser call", ["Voice JS SDK", "laptop mic"]);
node(56, 760, 208, 120, "user", C.users, "Dispatch board", ["live view while", "you talk"]);

// ---------- Twilio ----------
node(340, 175, 360, 150, "wave", C.twilio, "ConversationRelay", ["Speech-to-text · per-character voices", "barge-in · DTMF"]);
node(340, 350, 360, 120, "hook", C.twilio, "Programmable Voice", ["TwiML webhooks · status callbacks", "outbound calls (REST API)"]);
node(340, 500, 360, 110, "browser", C.twilio, "Voice JS SDK + TwiML App", ["browser calls → same TwiML"]);
node(340, 640, 360, 100, "sms", C.twilio, "Messaging (SMS), optional", ["debrief text · off until number registered"]);
node(340, 770, 360, 110, "wave", C.twilio, "<Gather> speech fallback", ["trial-friendly mode"]);

// ---------- Vercel ----------
node(800, 200, 515, 100, "socket", C.vercel, "/api/relay  (WebSocket)", ["ConversationRelay session · streams tokens back"]);
node(800, 360, 440, 100, "hook", C.vercel, "/api/voice · /api/gather · /api/twilio/status", ["TwiML responses · call lifecycle"]);
// Engine (big)
out.push(`<rect x="800" y="490" width="515" height="225" rx="10" fill="#fff" stroke="${C.engine}" stroke-width="2" filter="url(#sh)"/>`);
out.push(`<rect x="816" y="506" width="48" height="48" rx="9" fill="${C.engine}"/><g transform="translate(840 530)">${ICONS.gear}</g>`);
out.push(`<text x="880" y="526" font-size="17" font-weight="800" fill="${C.ink}">Scenario Engine</text>`);
out.push(`<text x="880" y="547" font-size="13" fill="${C.sub}">deterministic: decides what the caller may say</text>`);
chip(816, 572, 235, "Scenario bibles (true facts)", C.engine);
chip(1063, 572, 236, "Reveal rules", C.engine);
chip(816, 612, 235, "Panic model 0–100", C.engine);
chip(1063, 612, 236, "Timed events", C.engine);
chip(816, 652, 483, "Scoring rubric → supervisor debrief", C.engine);
node(800, 735, 250, 85, "key", C.vercel, "/api/browser-call", ["SDK access token"]);
node(1065, 735, 250, 85, "chart", C.vercel, "/api/calls/:id", ["live call state"]);
node(800, 840, 515, 80, "chart", C.vercel, "Dispatch board UI", ["shadcn/ui · 3D city (three.js) · panic(t) plot · debrief"]);

// ---------- Groq ----------
node(1416, 175, 328, 110, "spark", C.groq, "Analyzer", ["qwen3.8-27b · JSON", "facts asked + dispatcher tone"]);
node(1416, 305, 328, 110, "spark", C.groq, "Caller NPC", ["streamed reply · sees only", "the facts it's allowed to say"]);
node(1416, 435, 328, 110, "spark", C.groq, "Supervisor", ["coaching notes + tip"]);
out.push(`<text x="1580" y="572" font-size="12" text-anchor="middle" fill="${C.sub}">auto-fallback: gpt-oss-120b / 20b</text>`);

// ---------- Neon ----------
node(1416, 700, 328, 150, "db", C.neon, "Postgres", ["calls · turns · shifts", "call state (JSONB)", "serverless driver"]);

// ---------- Arrows ----------

wire([[264, 250], [338, 250]], { n: 1, at: [301, 250] });
wire([[264, 555], [338, 555]], { n: 1, at: [301, 555] });
wire([[520, 500], [520, 472]]);
wire([[702, 250], [798, 250]], { n: 3, at: [750, 250], both: true });
wire([[700, 410], [798, 410]], { n: 2, at: [749, 410] });
wire([[1290, 300], [1290, 488]], { n: 4, at: [1290, 394] });
wire([[1315, 540], [1360, 540], [1360, 360], [1414, 360]], { n: 5, at: [1360, 450] });
wire([[1315, 690], [1370, 690], [1370, 745], [1414, 745]], { n: 6, at: [1370, 718] });
wire([[1315, 800], [1414, 800]]);
wire([[800, 690], [702, 690]], { n: 7, at: [751, 690] });
wire([[1057, 920], [1057, 975], [160, 975], [160, 882]], { n: 8, at: [620, 975] });

// ---------- Step legend ----------
const steps = [
  ["1", "Call connects (phone or browser)"],
  ["2", "Twilio fetches TwiML"],
  ["3", "Live speech ⇄ text over WebSocket"],
  ["4", "Engine runs the turn"],
  ["5", "Analyze → reveal rules → caller reply"],
  ["6", "Turns + state saved"],
  ["7", "Call ends → debrief saved (+ optional SMS)"],
  ["8", "Board updates live"],
];
out.push(`<line x1="40" y1="1005" x2="${W - 40}" y2="1005" stroke="#E3E8ED"/>`);
steps.forEach(([n, t], i) => {
  const lx = 40 + (i % 4) * 430;
  const ly = 1032 + Math.floor(i / 4) * 34;
  out.push(`<circle cx="${lx + 13}" cy="${ly}" r="13" fill="${C.ink}"/><text x="${lx + 13}" y="${ly + 5}" font-size="14" font-weight="700" text-anchor="middle" fill="#fff">${n}</text>`);
  out.push(`<text x="${lx + 32}" y="${ly + 5}" font-size="13.5" fill="${C.ink}">${esc(t)}</text>`);
});
out.push(`<text x="40" y="1104" font-size="12.5" fill="${C.sub}">Safety: spoken training disclaimer on every call · real-emergency phrases break character and direct the caller to their local emergency number · per-call time cap and rate limits.</text>`);

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Segoe UI, Inter, Helvetica, Arial, sans-serif">
<defs>
  <filter id="sh" x="-5%" y="-5%" width="110%" height="120%"><feDropShadow dx="0" dy="1.5" stdDeviation="2" flood-color="#1b2a3a" flood-opacity="0.10"/></filter>
  <marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="${C.line}"/></marker>
  <marker id="ahs" viewBox="0 0 10 10" refX="1" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M10 0L0 5L10 10z" fill="${C.line}"/></marker>
</defs>
<rect width="100%" height="100%" fill="${C.bg}"/>
${out.join("\n")}
</svg>`;
fs.mkdirSync("docs", { recursive: true });
fs.writeFileSync("docs/architecture.svg", svg);
console.log("wrote docs/architecture.svg");
