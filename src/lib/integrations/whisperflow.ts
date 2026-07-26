import { env, requireCredentials, useReal } from "@/lib/config";

export interface TranscriptionResult {
  text: string;
  lang: string;
  provider: string;
  mocked: boolean;
}

/**
 * Sample utterances for mock mode, phrased the way people actually speak to a
 * voice assistant (informal, partial) so retrieval gets exercised properly.
 */
const MOCK_UTTERANCES = [
  "መታወቂያዬ ጠፋብኝ ምን ማድረግ አለብኝ?",
  "የመኖሪያ ማረጋገጫ ደብዳቤ ለማውጣት ምን ያስፈልጋል?",
  "መታወቂያ ማደስ እፈልጋለሁ",
  "የልደት ወረቀት ማውጣት እንዴት ነው?",
  "ቤት ቀይሬያለሁ አድራሻ መቀየር እፈልጋለሁ",
  "የቤተሰብ ማስረጃ ማውጣት እፈልጋለሁ",
];

let mockCursor = 0;

/**
 * Dictating a single form field should return a plausible value for that field,
 * not a whole question — otherwise mock mode fills the form with nonsense.
 */
function mockFieldValue(fieldKey: string): string {
  if (/name/.test(fieldKey)) return "አበበ ከበደ ታደሰ";
  if (/id_number/.test(fieldKey)) return "AA-03-0842176";
  if (/expiry/.test(fieldKey)) return "14/09/2026";
  if (/date|birth/.test(fieldKey)) return "12/04/1988";
  if (/phone/.test(fieldKey)) return "0911223344";
  if (/woreda/.test(fieldKey)) return "03";
  if (/kebele/.test(fieldKey)) return "08";
  if (/subcity/.test(fieldKey)) return "ቦሌ";
  if (/house/.test(fieldKey)) return "412";
  if (/members/.test(fieldKey)) return "ሳሙኤል አበበ ከበደ, ልጅ, 03/11/2019";
  if (/years/.test(fieldKey)) return "7";
  return "አዲስ አበባ";
}

export async function transcribe(
  audio: ArrayBuffer,
  opts: { mimeType: string; lang?: string; hint?: string } = {
    mimeType: "audio/webm",
  }
): Promise<TranscriptionResult> {
  if (!useReal.whisperflow) {
    const isFieldDictation = Boolean(opts.hint) && opts.hint !== "question";
    let text: string;
    if (isFieldDictation) {
      text = mockFieldValue(opts.hint as string);
    } else {
      text = MOCK_UTTERANCES[mockCursor % MOCK_UTTERANCES.length];
      mockCursor += 1;
    }
    return { text, lang: "am", provider: "mock:whisperflow", mocked: true };
  }

  requireCredentials("Whisperflow", {
    WHISPERFLOW_BASE_URL: env.whisperflow.baseUrl,
    WHISPERFLOW_API_KEY: env.whisperflow.apiKey,
  });

  const form = new FormData();
  form.append(
    "file",
    new Blob([audio], { type: opts.mimeType }),
    "recording.webm"
  );
  form.append("language", opts.lang ?? "am");

  const response = await fetch(
    `${env.whisperflow.baseUrl.replace(/\/$/, "")}/v1/transcribe`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${env.whisperflow.apiKey}` },
      body: form,
    }
  );

  if (!response.ok) {
    throw new Error(
      `Whisperflow returned ${response.status}: ${await response.text()}`
    );
  }

  const payload = (await response.json()) as { text?: string; language?: string };
  if (!payload.text) throw new Error("Whisperflow returned an empty transcript");

  return {
    text: payload.text.trim(),
    lang: payload.language ?? opts.lang ?? "am",
    provider: "whisperflow",
    mocked: false,
  };
}
