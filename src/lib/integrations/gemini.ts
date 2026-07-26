import { env, requireCredentials } from "@/lib/config";
import type { OcrResult } from "./google-vision";
import type { SpeechResult } from "./elevenlabs";

type GeminiResponse = {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
        inlineData?: { data?: string; mimeType?: string };
      }>;
    };
  }>;
  error?: { message?: string };
};

function endpoint(model: string): string {
  return `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;
}

async function generate(
  model: string,
  body: Record<string, unknown>
): Promise<GeminiResponse> {
  requireCredentials("Gemini", { GEMINI_API_KEY: env.gemini.apiKey });

  const response = await fetch(endpoint(model), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": env.gemini.apiKey,
    },
    body: JSON.stringify(body),
  });
  const payload = (await response.json()) as GeminiResponse;

  if (!response.ok || payload.error?.message) {
    throw new Error(
      `Gemini returned ${response.status}: ${
        payload.error?.message ?? JSON.stringify(payload)
      }`
    );
  }
  return payload;
}

export async function ocrWithGemini(
  bytes: Uint8Array,
  opts: { mimeType: string; fileName: string }
): Promise<OcrResult> {
  const payload = await generate(env.gemini.ocrModel, {
    contents: [
      {
        role: "user",
        parts: [
          {
            text:
              "Transcribe every visible word in this document exactly. Preserve Amharic (Ge'ez script), English, numbers, line order, headings, and form fields. Do not summarize, translate, guess missing text, or add commentary. Return only the transcription.",
          },
          {
            inlineData: {
              mimeType: opts.mimeType,
              data: Buffer.from(bytes).toString("base64"),
            },
          },
        ],
      },
    ],
    generationConfig: {
      temperature: 0,
      maxOutputTokens: 8192,
    },
  });

  const text = (payload.candidates?.[0]?.content?.parts ?? [])
    .map((part) => part.text ?? "")
    .join("")
    .trim();

  if (!text) throw new Error("Gemini found no readable text in the document.");
  return {
    text,
    provider: `gemini:${env.gemini.ocrModel}`,
    mocked: false,
  };
}

export async function speakWithGemini(
  text: string,
  lang: "am" | "en"
): Promise<SpeechResult> {
  const direction =
    lang === "am"
      ? "Read the following naturally and clearly in Amharic:"
      : "Read the following naturally and clearly in English:";
  const payload = await generate(env.gemini.ttsModel, {
    contents: [
      {
        role: "user",
        parts: [{ text: `${direction}\n${text.slice(0, 1200)}` }],
      },
    ],
    generationConfig: {
      responseModalities: ["AUDIO"],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: env.gemini.ttsVoice },
        },
      },
    },
  });

  const audio = (payload.candidates?.[0]?.content?.parts ?? [])
    .map((part) => part.inlineData)
    .find((data) => data?.data);
  if (!audio?.data) throw new Error("Gemini returned no audio.");

  const sourceMime = audio.mimeType ?? "audio/L16;codec=pcm;rate=24000";
  if (/pcm|l16/i.test(sourceMime)) {
    const pcm = Buffer.from(audio.data, "base64");
    return {
      mode: "audio",
      audioBase64: pcmToWav(pcm, 24_000).toString("base64"),
      mimeType: "audio/wav",
      provider: `gemini:${env.gemini.ttsModel}:${env.gemini.ttsVoice}`,
      mocked: false,
    };
  }

  return {
    mode: "audio",
    audioBase64: audio.data,
    mimeType: sourceMime,
    provider: `gemini:${env.gemini.ttsModel}:${env.gemini.ttsVoice}`,
    mocked: false,
  };
}

function pcmToWav(pcm: Buffer, sampleRate: number): Buffer {
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}
