import { useReal } from "@/lib/config";
import { handle, json } from "@/lib/http";
import { getKnowledgeBase } from "@/lib/kb";

/**
 * Which integrations are live right now, plus knowledge-base size. Drives the
 * mock-mode banner in the UI so nobody demos live payments by accident.
 */
export async function GET(): Promise<Response> {
  return handle(async () => {
    const integrations = {
      gemini: useReal.gemini,
      addisAi: useReal.addisAi,
      whisperflow: useReal.whisperflow,
      elevenlabs: useReal.elevenlabs,
      vision: useReal.vision,
      telebirr: useReal.telebirr,
      sms: useReal.sms,
      supabase: useReal.supabase,
    };

    const liveCount = Object.values(integrations).filter(Boolean).length;
    const kb = getKnowledgeBase();

    return json({
      mode:
        liveCount === 0
          ? "mock"
          : liveCount === Object.keys(integrations).length
            ? "live"
            : "mixed",
      integrations,
      kb: {
        version: kb.meta.version,
        services: kb.services.length,
        documents: kb.documents.length,
        translationStatus: kb.meta.translation_status,
      },
    });
  });
}
