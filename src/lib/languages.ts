// Automatic language detection and reply. ConversationRelay (Deepgram, `multi`)
// tags every prompt with the detected BCP-47 `lang`; when it changes we switch
// TTS (and pin STT) to that language and tell the caller model to answer in it.
// Voice ids are Twilio's documented ElevenLabs defaults per language.

export type Lang = {
  /** Short code stored in call state. */
  id: string;
  /** English name, used in the caller prompt. */
  name: string;
  /** BCP-47 tag Twilio uses for TTS/STT. */
  tag: string;
  voice: string;
  guard: string;
  fallback: string;
};

export const DEFAULT_LANG = "en";

export const LANGUAGES: Record<string, Lang> = {
  en: {
    id: "en", name: "English", tag: "en-US", voice: "",
    guard: "This is a training line, not an emergency service. If you have a real emergency, hang up now and call your local emergency number.",
    fallback: "Sorry... the line is breaking up... can you say that again?",
  },
  es: {
    id: "es", name: "Spanish", tag: "es-ES", voice: "6xftrpatV0jGmFHxDjUv",
    guard: "Esta es una línea de entrenamiento, no un servicio de emergencias. Si tiene una emergencia real, cuelgue ahora y llame a su número de emergencias local.",
    fallback: "Perdón... se corta la línea... ¿puede repetir eso?",
  },
  fr: {
    id: "fr", name: "French", tag: "fr-FR", voice: "a5n9pJUnAhX4fn7lx3uo",
    guard: "Ceci est une ligne d'entraînement, pas un service d'urgence. En cas d'urgence réelle, raccrochez maintenant et appelez votre numéro d'urgence local.",
    fallback: "Pardon... la ligne coupe... vous pouvez répéter ?",
  },
  hi: {
    id: "hi", name: "Hindi", tag: "hi-IN", voice: "IvLWq57RKibBrqZGpQrC",
    guard: "यह एक प्रशिक्षण लाइन है, आपातकालीन सेवा नहीं। अगर आपको सच में आपातकाल है, तो अभी फ़ोन काटें और अपने स्थानीय आपातकालीन नंबर पर कॉल करें।",
    fallback: "माफ़ कीजिए... लाइन कट रही है... क्या आप दोबारा बोल सकते हैं?",
  },
  de: {
    id: "de", name: "German", tag: "de-DE", voice: "FTNCalFNG5bRnkkaP5Ug",
    guard: "Dies ist eine Trainingsleitung, kein Notdienst. Bei einem echten Notfall legen Sie jetzt auf und wählen Sie Ihre örtliche Notrufnummer.",
    fallback: "Entschuldigung... die Leitung bricht ab... können Sie das wiederholen?",
  },
};

/** Map a BCP-47 tag from Twilio ("es-MX", "hi", "en-US") to a supported language id, or null. */
export function langFromTag(tag: unknown): string | null {
  if (typeof tag !== "string") return null;
  const id = tag.toLowerCase().split(/[-_]/)[0];
  return LANGUAGES[id] ? id : null;
}

export const getLang = (id?: string): Lang => LANGUAGES[id ?? DEFAULT_LANG] ?? LANGUAGES[DEFAULT_LANG];

/** `language` WebSocket message that switches TTS + STT, with full settings (Twilio doesn't fill defaults mid-call). */
export function switchMessage(id: string) {
  const l = getLang(id);
  return {
    type: "language",
    ttsLanguage: l.tag,
    transcriptionLanguage: l.tag,
    ...(l.voice ? { ttsProvider: "ElevenLabs", voice: l.voice } : {}),
    transcriptionProvider: "Deepgram",
    speechModel: "nova-3-general",
  };
}

/** `<Language>` children for the TwiML so every supported language is declared up front. */
export function languageTwiml(enVoice: { provider: string; voice: string }, esc: (s: string) => string): string {
  const el = (code: string, provider: string, voice: string) =>
    `<Language code="${code}" ttsProvider="${esc(provider)}" voice="${esc(voice)}" transcriptionProvider="Deepgram" speechModel="nova-3-general"/>`;
  return (
    el("en-US", enVoice.provider, enVoice.voice) +
    Object.values(LANGUAGES).filter((l) => l.id !== "en").map((l) => el(l.tag, "ElevenLabs", l.voice)).join("") +
    `<Language code="multi" ttsProvider="ElevenLabs" voice="ygiXC2Oa1BiHksD3WkJZ" transcriptionProvider="Deepgram" speechModel="nova-3-general"/>`
  );
}
