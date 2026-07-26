import { env, requireCredentials, useReal } from "@/lib/config";

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ChatRequest {
  system: string;
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  /** ISO 639-1; Addis AI needs this to pick the right tokenizer. */
  lang?: "am" | "en" | "om";
}

export interface ChatResult {
  text: string;
  provider: string;
  mocked: boolean;
}

/**
 * Model inference on Addis AI infra.
 *
 * Uses the native chat_generate contract (x-api-key + prompt/system), not the
 * OpenAI-compatible path. `mockText` is returned while USE_REAL_ADDIS_AI is off,
 * and is also the fallback if a live call fails at the call site.
 */
export async function chat(
  request: ChatRequest,
  mockText: string
): Promise<ChatResult> {
  if (!useReal.addisAi) {
    return { text: mockText, provider: "mock:addis-ai", mocked: true };
  }

  requireCredentials("Addis AI", {
    ADDIS_AI_BASE_URL: env.addisAi.baseUrl,
    ADDIS_AI_API_KEY: env.addisAi.apiKey,
  });

  const userMessages = request.messages.filter((m) => m.role === "user");
  const historyMessages = request.messages.filter(
    (m) => m.role === "user" || m.role === "assistant"
  );
  const prompt =
    userMessages[userMessages.length - 1]?.content ??
    request.messages[request.messages.length - 1]?.content ??
    "";

  if (!prompt.trim()) {
    throw new Error("Addis AI chat called with an empty prompt");
  }

  // conversation_history is everything before the current prompt turn.
  const conversationHistory =
    historyMessages.length > 1
      ? historyMessages.slice(0, -1).map((m) => ({
          role: m.role,
          content: m.content,
        }))
      : undefined;

  const targetLanguage = request.lang === "en" ? "en" : request.lang === "om" ? "om" : "am";

  const response = await fetch(
    `${env.addisAi.baseUrl.replace(/\/$/, "")}/api/v1/chat_generate`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": env.addisAi.apiKey,
      },
      body: JSON.stringify({
        prompt,
        target_language: targetLanguage,
        system: request.system,
        conversation_history: conversationHistory,
        generation_config: {
          temperature: request.temperature ?? 0.2,
          maxOutputTokens: request.maxTokens ?? 600,
        },
      }),
    }
  );

  if (!response.ok) {
    throw new Error(
      `Addis AI returned ${response.status}: ${await response.text()}`
    );
  }

  const payload = (await response.json()) as {
    status?: string;
    data?: {
      response_text?: string;
      modelVersion?: string;
    };
    response_text?: string;
    choices?: { message?: { content?: string } }[];
    modelVersion?: string;
  };

  const text =
    payload.data?.response_text?.trim() ||
    payload.response_text?.trim() ||
    payload.choices?.[0]?.message?.content?.trim() ||
    "";

  if (!text) throw new Error("Addis AI returned an empty completion");

  return {
    text,
    provider: `addis-ai:${
      payload.data?.modelVersion ?? payload.modelVersion ?? env.addisAi.model
    }`,
    mocked: false,
  };
}
