import { badRequest, handle, json, notFound } from "@/lib/http";
import { queryDb, withDb } from "@/lib/db/store";
import { matchDocumentType } from "@/lib/rag";
import { buildFlags, extractFields } from "@/lib/reader/extract";
import { buildDeterministicSummary } from "@/lib/reader/summarize";
import { userIdFrom } from "@/lib/session";

interface RouteContext {
  params: Promise<{ documentId: string }>;
}

export async function GET(
  request: Request,
  context: RouteContext
): Promise<Response> {
  return handle(async () => {
    const { documentId } = await context.params;
    const userId = userIdFrom(request);
    const document = await queryDb(
      (db) =>
        db.documents.find((d) => d.id === documentId && d.userId === userId) ??
        null
    );
    if (!document) return notFound("Document not found.");
    return json({ document });
  });
}

/**
 * Saves user corrections to the OCR text and re-derives everything downstream
 * from the corrected version, so a bad read never propagates into a form.
 * Recomputation is deterministic (no model call) to keep the edit instant.
 */
export async function PATCH(
  request: Request,
  context: RouteContext
): Promise<Response> {
  return handle(async () => {
    const { documentId } = await context.params;
    const userId = userIdFrom(request);
    const body = (await request.json()) as { ocrEdited?: string };
    const corrected = (body.ocrEdited ?? "").trim();
    if (!corrected) return badRequest("Corrected text cannot be empty.");

    const updated = await withDb((db) => {
      const document = db.documents.find(
        (d) => d.id === documentId && d.userId === userId
      );
      if (!document) return null;

      const { document: kbDocument } = matchDocumentType(corrected);
      const parsedFields = extractFields(corrected);
      const flags = buildFlags(corrected, parsedFields);
      const { summaryAm, summaryEn } = buildDeterministicSummary({
        document: kbDocument,
        fields: parsedFields,
        flags,
      });

      document.ocrEdited = corrected;
      document.docTypeId = kbDocument?.id ?? null;
      document.docTypeLabelAm = kbDocument?.name_am ?? "ያልታወቀ ሰነድ";
      document.docTypeLabelEn = kbDocument?.name_en ?? "Unidentified document";
      document.parsedFields = parsedFields;
      document.flags = flags;
      document.summaryAm = summaryAm;
      document.summaryEn = summaryEn;

      return { ...document };
    });

    if (!updated) return notFound("Document not found.");
    return json({ document: updated });
  });
}
