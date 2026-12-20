// Twilio balance check. Run: pnpm balance   (exit code 1 when below BALANCE_WARN, default $5)
import twilio from "twilio";

async function main() {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  if (!sid || !token) throw new Error("TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN missing (.env.local)");
  const client = twilio(sid, token);
  const [bal, acct] = await Promise.all([client.api.v2010.accounts(sid).balance.fetch(), client.api.v2010.accounts(sid).fetch()]);
  const amount = Number(bal.balance);
  const warn = Number(process.env.BALANCE_WARN ?? 5);
  console.log(`Twilio balance: ${amount.toFixed(2)} ${bal.currency} (account type: ${acct.type}, status: ${acct.status})`);
  if (amount < warn) {
    console.log(`LOW: below ${warn} ${bal.currency}. Top up before recording or judging.`);
    process.exit(1);
  }
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(2);
});
