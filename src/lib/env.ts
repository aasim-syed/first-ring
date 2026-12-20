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
    return process.env.GROQ_CALLER_MODEL || "qwen/qwen3.8-27b";
  },
  /** Small fast model for analysing the dispatcher's words (latency matters). */
  get fastModel() {
    return process.env.GROQ_FAST_MODEL || "qwen/qwen3.8-27b";
  },
  get twilioSid() {
    return req("TWILIO_ACCOUNT_SID");
  },
  get twilioToken() {
    return req("TWILIO_AUTH_TOKEN");
  },
  get twilioApiKey() {
    return req("TWILIO_API_KEY");
  },
  get twilioApiSecret() {
    return req("TWILIO_API_SECRET");
  },
  get twimlAppSid() {
    return req("TWILIO_TWIML_APP_SID");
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
    // Never honoured in production, so a stray env var can't open the webhooks.
    return process.env.SKIP_TWILIO_SIGNATURE === "1" && process.env.NODE_ENV !== "production";
  },
  /** Detect the dispatcher's language per utterance and have the caller answer in it (ConversationRelay only). */
  get autoLanguage() {
    return process.env.AUTO_LANGUAGE === "1";
  },
  /** Ambience clips via ConversationRelay `play` (experimental). */
  get ambience() {
    return process.env.AMBIENCE === "1";
  },
  /** Caller cuts in on long dispatcher turns; needs partial transcripts (experimental). */
  get talkOver() {
    return process.env.TALK_OVER === "1";
  },
  /** Seconds of dispatcher silence before the caller says "are you there?". 0 disables. */
  get silenceSec() {
    const n = Number(process.env.SILENCE_SEC ?? 9);
    return Number.isFinite(n) && n > 0 ? n : 0;
  },
  /** Voice-aware panic: fork the dispatcher's audio (Media Streams) and react to loudness and speaking rate. */
  get voiceAware() {
    return process.env.VOICE_AWARE === "1";
  },
  get mediaUrl() {
    return process.env.MEDIA_WS_URL || this.baseUrl.replace(/^http/, "ws") + "/api/media";
  },
  get sendSms() {
    return process.env.SEND_SMS !== "0";
  },
};
