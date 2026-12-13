// Sanity-checks your keys: Groq models, Neon connection, Twilio account + number.
// Run: pnpm check
import { neon } from "@neondatabase/serverless";
import twilio from "twilio";

const ok = (m: string) => console.log(`✓ ${m}`);
const bad = (m: string) => console.log(`✗ ${m}`);

async function main() {
  // Groq
  if (!process.env.GROQ_API_KEY) bad("GROQ_API_KEY missing");
  else {
    const r = await fetch("https://api.groq.com/openai/v1/models", {
      headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
    });
    if (!r.ok) bad(`Groq: HTTP ${r.status}`);
    else {
      const ids: string[] = (await r.json()).data.map((m: { id: string }) => m.id);
      const want = [process.env.GROQ_CALLER_MODEL || "llama-3.3-70b-versatile", process.env.GROQ_FAST_MODEL || "llama-3.1-8b-instant"];
      for (const w of want) {
        if (ids.includes(w)) ok(`Groq model ${w}`);
        else bad(`Groq model ${w}`);
      }
      if (want.some((w) => !ids.includes(w))) console.log("  Available:", ids.join(", "));
    }
  }

  // Neon
  if (!process.env.DATABASE_URL) bad("DATABASE_URL missing");
  else {
    try {
      const rows = (await neon(process.env.DATABASE_URL)`SELECT to_regclass('public.calls') AS t`) as { t: string | null }[];
      if (rows[0]?.t) ok("Neon connected, tables exist");
      else bad("Neon connected but tables missing: run pnpm db:migrate");
    } catch (e) {
      bad(`Neon: ${(e as Error).message}`);
    }
  }

  // Twilio
  const { TWILIO_ACCOUNT_SID: sid, TWILIO_AUTH_TOKEN: tok, TWILIO_PHONE_NUMBER: num } = process.env;
  if (!sid || !tok) bad("TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN missing");
  else {
    try {
      const c = twilio(sid, tok);
      const acct = await c.api.v2010.accounts(sid).fetch();
      ok(`Twilio account "${acct.friendlyName}" type=${acct.type} status=${acct.status}`);
      if (acct.type === "Trial") console.log("  ⚠ Trial account: ConversationRelay is unavailable. Use VOICE_MODE=gather or apply the hackathon credit code.");
      const bal = await c.api.v2010.accounts(sid).balance.fetch().catch(() => null);
      if (bal) ok(`Balance: ${bal.balance} ${bal.currency}`);
      const nums = await c.incomingPhoneNumbers.list({ limit: 5 });
      if (!nums.length) bad("No Twilio phone number yet: get one in the console");
      for (const n of nums) console.log(`  number ${n.phoneNumber}  voiceUrl=${n.voiceUrl || "(not set)"}`);
      if (num && !nums.some((n) => n.phoneNumber === num)) bad(`TWILIO_PHONE_NUMBER ${num} not found on this account`);
    } catch (e) {
      bad(`Twilio: ${(e as Error).message}`);
    }
  }
}

main();
