// Central place for configuration. Every value comes from environment variables.
// See .env.example for descriptions.

function req(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable: ${name}`);
  return v;
}

export const env = {
  get databaseUrl() {
    return req("DATABASE_URL");
  },
  get groqKey() {
    return req("GROQ_API_KEY");
  },
  /** Model that plays the caller (quality matters). */
  get callerModel() {
    return process.env.GROQ_CALLER_MODEL || "llama-3.3-70b-versatile";
  },
  /** Small fast model for analysing the dispatcher's words (latency matters). */
  get fastModel() {
    return process.env.GROQ_FAST_MODEL || "llama-3.1-8b-instant";
  },
  get twilioSid() {
    return req("TWILIO_ACCOUNT_SID");
  },
  get twilioToken() {
    return req("TWILIO_AUTH_TOKEN");
  },
  get twilioNumber() {
    return req("TWILIO_PHONE_NUMBER");
  },
  /** Public https URL of the deployed app, no trailing slash. */
  get baseUrl() {
    return req("PUBLIC_BASE_URL").replace(/\/$/, "");
  },
  /**
   * Public wss URL for ConversationRelay. Defaults to <baseUrl>/api/relay.
   * For local dev point it at the dev relay tunnel (see README).
   */
  get relayUrl() {
    return (
      process.env.RELAY_WS_URL ||
      this.baseUrl.replace(/^http/, "ws") + "/api/relay"
    );
  },
  /** "relay" (ConversationRelay, needs a non-trial account) or "gather" (works on trial). */
  get voiceMode(): "relay" | "gather" {
    return process.env.VOICE_MODE === "gather" ? "gather" : "relay";
  },
  get appSecret() {
    return req("APP_SECRET");
  },
  get skipSignature() {
    return process.env.SKIP_TWILIO_SIGNATURE === "1";
  },
  get sendSms() {
    return process.env.SEND_SMS !== "0";
  },
};
