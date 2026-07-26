import { randomUUID } from "crypto";
import { env, requireCredentials, useReal } from "@/lib/config";
import { speakWithEdgeTts } from "./edge-tts";
import { speakWithGemini } from "./gemini";

export type SpeechResult =
  | { mode: "browser"; text: string; provider: string; mocked: true }
  | {
      mode: "audio";
      audioBase64: string;
      mimeType: string;
      provider: string;
      mocked: false;
    };

/**
 * Text to speech for Amharic-first demos.
 *
 * Preference order:
 * 1. Gemini multilingual TTS
 * 2. Addis Voices 2 (native Amharic, paid wallet)
 * 3. ElevenLabs (custom/cloned voice ID required on free plans)
 * 4. Microsoft Edge Read Aloud via msedge-tts (free Amharic neural voices)
 * 5. Browser Web Speech API (Amharic system voice when installed)
 */
export async function speak(
  text: string,
  opts: { lang?: string } = {}
): Promise<SpeechResult> {
  const lang = opts.lang === "en" ? "en" : "am";
  const errors: string[] = [];

  if (useReal.gemini) {
    try {
      return await speakWithGemini(text, lang);
    } catch (error) {
      errors.push(`gemini: ${(error as Error).message}`);
    }
  }

  if (useReal.addisAi) {
    try {
      return await speakWithAddis(text, lang);
    } catch (error) {
      errors.push(`addis: ${(error as Error).message}`);
    }
  }

  if (useReal.elevenlabs && env.elevenlabs.apiKey) {
    if (!env.elevenlabs.voiceId) {
      errors.push(
        "elevenlabs: set ELEVENLABS_VOICE_ID to a custom/cloned voice (free plans cannot use library voices via API)"
      );
    } else {
      try {
        return await speakWithElevenLabs(text);
      } catch (error) {
        errors.push(`elevenlabs: ${(error as Error).message}`);
      }
    }
  }

  // Free Amharic neural voices — no API key.
  try {
    return await speakWithEdgeTts(text, {
      voice:
        lang === "en"
          ? process.env.EDGE_TTS_VOICE_EN || "en-US-JennyNeural"
          : process.env.EDGE_TTS_VOICE || "am-ET-MekdesNeural",
    });
  } catch (error) {
    errors.push(`edge-tts: ${(error as Error).message}`);
    console.warn(
      "[guday-geday] All neural TTS providers failed; falling back to browser speech.",
      errors.join(" | ")
    );
    return {
      mode: "browser",
      text,
      provider: "mock:tts-browser-fallback",
      mocked: true,
    };
  }
}

async function speakWithAddis(
  text: string,
  lang: "am" | "en"
): Promise<SpeechResult> {
  requireCredentials("Addis AI", {
    ADDIS_AI_BASE_URL: env.addisAi.baseUrl,
    ADDIS_AI_API_KEY: env.addisAi.apiKey,
  });

  const voiceId = env.addisAi.voiceId || "am-hamen";
  const response = await fetch(
    `${env.addisAi.baseUrl.replace(/\/$/, "")}/api/v1/voice/generations`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": env.addisAi.apiKey,
      },
      body: JSON.stringify({
        text: text.slice(0, 1200),
        voice_id: voiceId,
        language: lang === "en" ? "am" : lang,
        output_format: "mp3_44100",
        client_request_id: randomUUID(),
      }),
    }
  );

  if (!response.ok) {
    throw new Error(
      `Addis Voices returned ${response.status}: ${await response.text()}`
    );
  }

  const payload = (await response.json()) as {
    data?: {
      audio_url?: string;
      audio_base64?: string;
      audio?: string;
    };
    audio_url?: string;
    audio?: string;
  };

  const data = payload.data ?? payload;
  const inline =
    (data as { audio_base64?: string }).audio_base64 ||
    (data as { audio?: string }).audio;

  if (inline) {
    const base64 = inline.includes(",") ? inline.split(",").pop()! : inline;
    return {
      mode: "audio",
      audioBase64: base64,
      mimeType: "audio/mpeg",
      provider: `addis-voices:${voiceId}`,
      mocked: false,
    };
  }

  const audioUrl =
    (data as { audio_url?: string }).audio_url || payload.audio_url;
  if (!audioUrl) {
    throw new Error("Addis Voices returned no audio_url or audio payload");
  }

  const audioResponse = await fetch(audioUrl);
  if (!audioResponse.ok) {
    throw new Error(
      `Failed to download Addis Voices clip (${audioResponse.status})`
    );
  }

  const buffer = Buffer.from(await audioResponse.arrayBuffer());
  return {
    mode: "audio",
    audioBase64: buffer.toString("base64"),
    mimeType: audioResponse.headers.get("content-type") ?? "audio/mpeg",
    provider: `addis-voices:${voiceId}`,
    mocked: false,
  };
}

async function speakWithElevenLabs(text: string): Promise<SpeechResult> {
  requireCredentials("ElevenLabs", {
    ELEVENLABS_API_KEY: env.elevenlabs.apiKey,
    ELEVENLABS_VOICE_ID: env.elevenlabs.voiceId,
  });

  const response = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${env.elevenlabs.voiceId}`,
    {
      method: "POST",
      headers: {
        "xi-api-key": env.elevenlabs.apiKey,
        "Content-Type": "application/json",
        Accept: "audio/mpeg",
      },
      body: JSON.stringify({
        text,
        model_id: "eleven_multilingual_v2",
        voice_settings: { stability: 0.4, similarity_boost: 0.75 },
      }),
    }
  );

  if (!response.ok) {
    throw new Error(
      `ElevenLabs returned ${response.status}: ${await response.text()}`
    );
  }

  const buffer = Buffer.from(await response.arrayBuffer());
  return {
    mode: "audio",
    audioBase64: buffer.toString("base64"),
    mimeType: "audio/mpeg",
    provider: "elevenlabs",
    mocked: false,
  };
}
