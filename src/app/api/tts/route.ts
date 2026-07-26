import { badRequest, handle, json } from "@/lib/http";
import { speak } from "@/lib/integrations/elevenlabs";

const MAX_CHARS = 1200;

export async function POST(request: Request): Promise<Response> {
  return handle(async () => {
    const body = (await request.json()) as { text?: string; lang?: string };
    const text = (body.text ?? "").trim();
    if (!text) return badRequest("Text to speak is required.");

    const result = await speak(text.slice(0, MAX_CHARS), { lang: body.lang });
    return json(result);
  });
}
