// Creates the database tables. Run: pnpm db:migrate
import { neon } from "@neondatabase/serverless";
import { SCHEMA } from "../src/lib/db";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set (put it in .env.local)");
  const sql = neon(url);
  for (const stmt of SCHEMA.split(";").map((s) => s.trim()).filter(Boolean)) {
    await sql.query(stmt);
  }
  console.log("✓ Database ready");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
