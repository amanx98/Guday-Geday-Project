import { badRequest, handle, json, MAX_UPLOAD_BYTES } from "@/lib/http";
import { transcribe } from "@/lib/integrations/whisperflow";

export async function POST(request: Request): Promise<Response> {
  return handle(async () => {
    const form = await request.formData();
    const audio = form.get("audio");
    if (!(audio instanceof File)) {
      return badRequest("An audio file is required under the 'audio' field.");
    }
    if (audio.size > MAX_UPLOAD_BYTES) {
      return badRequest("Recording is too large. Keep questions under a minute.");
    }

    const lang = typeof form.get("lang") === "string" ? String(form.get("lang")) : "am";
    const hint = typeof form.get("hint") === "string" ? String(form.get("hint")) : undefined;
    const result = await transcribe(await audio.arrayBuffer(), {
      mimeType: audio.type || "audio/webm",
      lang,
      hint,
    });

    return json(result);
  });
}
