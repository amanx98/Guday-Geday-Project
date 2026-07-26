/**
 * Single source of truth for "is this integration live yet?".
 *
 * Nothing in the app talks to a vendor SDK directly; every call goes through
 * src/lib/integrations/* which checks these flags. Default is all-mock so the
 * app runs end to end with zero credentials.
 */

function readFlag(name: string): boolean | undefined {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return undefined;
  return raw.trim().toLowerCase() === "true";
}

const master = readFlag("USE_REAL_APIS") ?? false;

function serviceFlag(name: string): boolean {
  return readFlag(name) ?? master;
}

export const useReal = {
  get gemini() {
    return serviceFlag("USE_REAL_GEMINI");
  },
  get addisAi() {
    return serviceFlag("USE_REAL_ADDIS_AI");
  },
  get whisperflow() {
    return serviceFlag("USE_REAL_WHISPERFLOW");
  },
  get elevenlabs() {
    return serviceFlag("USE_REAL_ELEVENLABS");
  },
  get vision() {
    return serviceFlag("USE_REAL_VISION");
  },
  get telebirr() {
    return serviceFlag("USE_REAL_TELEBIRR");
  },
  get sms() {
    return serviceFlag("USE_REAL_SMS");
  },
  get supabase() {
    return readFlag("USE_SUPABASE") ?? false;
  },
};

export const env = {
  gemini: {
    apiKey: process.env.GEMINI_API_KEY ?? "",
    ocrModel: process.env.GEMINI_OCR_MODEL ?? "gemini-2.5-flash",
    ttsModel:
      process.env.GEMINI_TTS_MODEL ?? "gemini-2.5-flash-preview-tts",
    ttsVoice: process.env.GEMINI_TTS_VOICE ?? "Kore",
  },
  addisAi: {
    baseUrl: process.env.ADDIS_AI_BASE_URL ?? "",
    apiKey: process.env.ADDIS_AI_API_KEY ?? "",
    model: process.env.ADDIS_AI_MODEL ?? "Addis-፩-አሌፍ",
    voiceId: process.env.ADDIS_AI_VOICE_ID ?? "am-hamen",
  },
  whisperflow: {
    baseUrl: process.env.WHISPERFLOW_BASE_URL ?? "",
    apiKey: process.env.WHISPERFLOW_API_KEY ?? "",
  },
  elevenlabs: {
    apiKey: process.env.ELEVENLABS_API_KEY ?? "",
    voiceId: process.env.ELEVENLABS_VOICE_ID ?? "",
  },
  vision: {
    apiKey: process.env.GOOGLE_VISION_API_KEY ?? "",
    credentialsJson: process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON ?? "",
  },
  telebirr: {
    baseUrl: process.env.TELEBIRR_BASE_URL ?? "",
    appId: process.env.TELEBIRR_APP_ID ?? "",
    appKey: process.env.TELEBIRR_APP_KEY ?? "",
    shortCode: process.env.TELEBIRR_SHORT_CODE ?? "",
    publicKey: process.env.TELEBIRR_PUBLIC_KEY ?? "",
  },
  sms: {
    username: process.env.AFRICAS_TALKING_USERNAME ?? "",
    apiKey: process.env.AFRICAS_TALKING_API_KEY ?? "",
    senderId: process.env.AFRICAS_TALKING_SENDER_ID ?? "GUDAY",
  },
};

/** Thrown when a flag is on but the credentials are missing. */
export class MissingCredentialsError extends Error {
  constructor(service: string, keys: string[]) {
    super(
      `${service} is switched to live mode but these env vars are empty: ${keys.join(
        ", "
      )}. Set them in .env.local or turn the flag back off.`
    );
    this.name = "MissingCredentialsError";
  }
}

export function requireCredentials(
  service: string,
  entries: Record<string, string>
): void {
  const missing = Object.entries(entries)
    .filter(([, value]) => !value)
    .map(([key]) => key);
  if (missing.length > 0) throw new MissingCredentialsError(service, missing);
}
