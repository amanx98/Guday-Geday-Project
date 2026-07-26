import {
  ALLOWED_UPLOAD_TYPES,
  badRequest,
  handle,
  json,
  MAX_UPLOAD_BYTES,
} from "@/lib/http";
import { newId, nowIso, queryDb, saveUpload, withDb } from "@/lib/db/store";
import { chat } from "@/lib/integrations/addis-ai";
import { ocr } from "@/lib/integrations/google-vision";
import { matchDocumentType } from "@/lib/rag";
import { buildFlags, extractFields } from "@/lib/reader/extract";
import { buildDeterministicSummary } from "@/lib/reader/summarize";
import { DOC_READER_SYSTEM_PROMPT, buildDocReaderUserMessage } from "@/prompts";
import { userIdFrom } from "@/lib/session";
import type { DocumentRecord } from "@/types/app";

export async function GET(request: Request): Promise<Response> {
  return handle(async () => {
    const userId = userIdFrom(request);
    const documents = await queryDb((db) =>
      db.documents
        .filter((doc) => doc.userId === userId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    );
    return json({ documents });
  });
}

export async function POST(request: Request): Promise<Response> {
  return handle(async () => {
    const userId = userIdFrom(request);
    const form = await request.formData();
    const file = form.get("file");

    if (!(file instanceof File)) {
      return badRequest("Attach the document under the 'file' field.");
    }
    if (file.size === 0) {
      return badRequest("The uploaded file is empty.");
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      return badRequest("File is larger than 10MB. Take a smaller photo.");
    }
    if (file.type && !ALLOWED_UPLOAD_TYPES.includes(file.type)) {
      return badRequest(
        `Unsupported file type ${file.type}. Upload a photo (JPEG/PNG/WebP) or a PDF.`
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const storagePath = await saveUpload(file.name || "upload", bytes);

    const ocrResult = await ocr(bytes, {
      mimeType: file.type || "image/jpeg",
      fileName: file.name || "upload",
    });

    const { document: kbDocument } = matchDocumentType(ocrResult.text);
    const parsedFields = extractFields(ocrResult.text);
    const flags = buildFlags(ocrResult.text, parsedFields);
    const { summaryAm, summaryEn } = buildDeterministicSummary({
      document: kbDocument,
      fields: parsedFields,
      flags,
    });

    let finalSummaryAm = summaryAm;
    let warning: string | undefined;

    try {
      const result = await chat(
        {
          system: DOC_READER_SYSTEM_PROMPT,
          lang: "am",
          messages: [
            {
              role: "user",
              content: buildDocReaderUserMessage({
                ocrText: ocrResult.text,
                candidateTypeEn: kbDocument?.name_en ?? null,
                candidateTypeAm: kbDocument?.name_am ?? null,
                candidateNotes: kbDocument?.notes ?? null,
              }),
            },
          ],
        },
        summaryAm
      );
      finalSummaryAm = result.text;
    } catch (error) {
      warning = `Model summary failed; showing the knowledge-base summary instead (${
        (error as Error).message
      })`;
    }

    const record: DocumentRecord = {
      id: newId("doc"),
      userId,
      fileName: file.name || "upload",
      mimeType: file.type || "image/jpeg",
      storagePath,
      ocrRaw: ocrResult.text,
      ocrProvider: ocrResult.provider,
      docTypeId: kbDocument?.id ?? null,
      docTypeLabelAm: kbDocument?.name_am ?? "ያልታወቀ ሰነድ",
      docTypeLabelEn: kbDocument?.name_en ?? "Unidentified document",
      summaryAm: finalSummaryAm,
      summaryEn,
      flags,
      parsedFields,
      createdAt: nowIso(),
    };

    await withDb((db) => {
      db.documents.push(record);
    });

    return json({ document: record, warning });
  });
}
