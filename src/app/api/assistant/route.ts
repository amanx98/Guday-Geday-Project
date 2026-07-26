import { badRequest, handle, json } from "@/lib/http";
import { chat } from "@/lib/integrations/addis-ai";
import {
  buildContext,
  buildGroundedAnswer,
  hitsToSources,
  noAnswerText,
  retrieve,
} from "@/lib/rag";
import { ASSISTANT_SYSTEM_PROMPT, buildAssistantUserMessage } from "@/prompts";
import type { Lang } from "@/types/kb";

export async function POST(request: Request): Promise<Response> {
  return handle(async () => {
    const body = (await request.json()) as { question?: string; lang?: Lang };
    const question = (body.question ?? "").trim();
    if (!question) return badRequest("A question is required.");
    const lang: Lang = body.lang === "en" ? "en" : "am";

    const hits = retrieve(question, 3);

    // No retrieval means there is nothing the model is permitted to answer
    // from, so it never gets called. This is the anti-hallucination guarantee:
    // an unanswerable question cannot reach a model that might improvise.
    if (hits.length === 0) {
      return json({
        answer: noAnswerText(lang),
        lang,
        sources: [],
        grounded: false,
        provider: "kb-guard",
      });
    }

    const groundedAnswer = buildGroundedAnswer(hits, lang);
    let answer = groundedAnswer;
    let provider = "kb-grounded";
    let warning: string | undefined;

    try {
      const result = await chat(
        {
          system: ASSISTANT_SYSTEM_PROMPT,
          lang,
          messages: [
            {
              role: "user",
              content: buildAssistantUserMessage(question, buildContext(hits)),
            },
          ],
        },
        groundedAnswer
      );
      answer = result.text;
      provider = result.provider;
    } catch (error) {
      warning = `Model call failed; answered from the knowledge base instead (${
        (error as Error).message
      })`;
    }

    return json({
      answer,
      lang,
      sources: hitsToSources(hits),
      grounded: true,
      provider,
      warning,
    });
  });
}
