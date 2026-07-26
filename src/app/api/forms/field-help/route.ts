import { badRequest, handle, json } from "@/lib/http";
import { getForm } from "@/lib/forms/catalog";
import { chat } from "@/lib/integrations/addis-ai";
import { getServiceById } from "@/lib/kb";
import { buildContext, retrieve } from "@/lib/rag";
import { FORM_FIELD_HELP_PROMPT } from "@/prompts";
import type { Lang } from "@/types/kb";

/**
 * Per-field explanation for the guided fill, grounded in the same knowledge
 * base the assistant uses. Falls back to the hand-written help text in the form
 * catalog, which is also what mock mode returns.
 */
export async function POST(request: Request): Promise<Response> {
  return handle(async () => {
    const body = (await request.json()) as {
      formId?: string;
      fieldKey?: string;
      lang?: Lang;
    };
    const lang: Lang = body.lang === "en" ? "en" : "am";

    const form = body.formId ? getForm(body.formId) : undefined;
    if (!form) return badRequest("Unknown form id.");
    const field = form.fields.find((f) => f.key === body.fieldKey);
    if (!field) return badRequest("Unknown field key.");

    const staticHelp = lang === "am" ? field.help_am : field.help_en;
    const service = getServiceById(form.serviceId);
    const context = buildContext(
      retrieve(service ? service.service_en : form.title_en, 2)
    );

    let help = staticHelp;
    let provider = "form-catalog";
    let warning: string | undefined;

    try {
      const result = await chat(
        {
          system: FORM_FIELD_HELP_PROMPT,
          lang,
          messages: [
            {
              role: "user",
              content: [
                `FORM: ${form.title_en} / ${form.title_am}`,
                `FIELD LABEL: ${field.label_en} / ${field.label_am}`,
                `FIELD TYPE: ${field.type}`,
                `WRITTEN GUIDANCE: ${field.help_am}`,
                "",
                context ? `CONTEXT:\n${context}` : "CONTEXT: (none)",
              ].join("\n"),
            },
          ],
          maxTokens: 200,
        },
        staticHelp
      );
      help = result.text;
      provider = result.provider;
    } catch (error) {
      warning = `Model call failed; showing the written guidance (${
        (error as Error).message
      })`;
    }

    return json({ help, provider, warning });
  });
}
