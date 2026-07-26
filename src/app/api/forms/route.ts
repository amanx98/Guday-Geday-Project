import { badRequest, handle, json } from "@/lib/http";
import { newId, nowIso, queryDb, withDb } from "@/lib/db/store";
import { autofillValues, getForm } from "@/lib/forms/catalog";
import { userIdFrom } from "@/lib/session";
import type { FormSession } from "@/types/app";

export async function GET(request: Request): Promise<Response> {
  return handle(async () => {
    const userId = userIdFrom(request);
    const { sessions, payments } = await queryDb((db) => ({
      sessions: db.formSessions
        .filter((session) => session.userId === userId)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      payments: db.payments.filter((payment) => payment.userId === userId),
    }));
    return json({ sessions, payments });
  });
}

/**
 * Starts a fill session. If a reader document is passed, its extracted fields
 * are used as the starting values — this is the whole reason the reader ships
 * first.
 */
export async function POST(request: Request): Promise<Response> {
  return handle(async () => {
    const userId = userIdFrom(request);
    const body = (await request.json()) as {
      formId?: string;
      sourceDocumentId?: string;
    };

    const form = body.formId ? getForm(body.formId) : undefined;
    if (!form) return badRequest("Unknown form id.");

    const values = await queryDb((db) => {
      if (!body.sourceDocumentId) return {};
      const document = db.documents.find(
        (doc) => doc.id === body.sourceDocumentId && doc.userId === userId
      );
      return document ? autofillValues(form, document.parsedFields) : {};
    });

    const session: FormSession = {
      id: newId("form"),
      userId,
      formId: form.id,
      values,
      status: "draft",
      sourceDocumentId: body.sourceDocumentId,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };

    await withDb((db) => {
      db.formSessions.push(session);
    });

    return json({ session });
  });
}
