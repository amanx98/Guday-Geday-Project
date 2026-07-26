import { badRequest, handle, json, notFound } from "@/lib/http";
import { nowIso, queryDb, withDb } from "@/lib/db/store";
import { getForm } from "@/lib/forms/catalog";
import * as telebirr from "@/lib/integrations/telebirr";
import { userIdFrom } from "@/lib/session";
import type { PaymentPurpose } from "@/types/app";

export async function GET(request: Request): Promise<Response> {
  return handle(async () => {
    const userId = userIdFrom(request);
    const payments = await queryDb((db) =>
      db.payments
        .filter((payment) => payment.userId === userId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    );
    return json({ payments });
  });
}

/**
 * Payment actions. Amounts are always derived server-side from the form catalog
 * or the task record — never taken from the request body.
 */
export async function POST(request: Request): Promise<Response> {
  return handle(async () => {
    const userId = userIdFrom(request);
    const body = (await request.json()) as {
      action?: "initiate" | "confirm";
      purpose?: PaymentPurpose;
      referenceId?: string;
      paymentId?: string;
    };

    if (body.action === "initiate") {
      if (!body.referenceId) return badRequest("referenceId is required.");

      if (body.purpose === "form_pdf") {
        const session = await queryDb(
          (db) =>
            db.formSessions.find(
              (s) => s.id === body.referenceId && s.userId === userId
            ) ?? null
        );
        if (!session) return notFound("Form session not found.");
        if (session.status === "paid") {
          return badRequest("This form has already been paid for.");
        }
        const form = getForm(session.formId);
        if (!form) return badRequest("Unknown form for this session.");

        const result = await telebirr.initiate({
          userId,
          purpose: "form_pdf",
          referenceId: session.id,
          amountEtb: form.priceEtb,
          description: form.title_en,
        });

        await withDb((db) => {
          const target = db.formSessions.find((s) => s.id === session.id);
          if (target) {
            target.paymentId = result.payment.id;
            target.status = "awaiting_payment";
            target.updatedAt = nowIso();
          }
        });

        return json(result);
      }

      if (body.purpose === "errand_escrow") {
        const task = await queryDb(
          (db) =>
            db.errandTasks.find(
              (t) => t.id === body.referenceId && t.userId === userId
            ) ?? null
        );
        if (!task) return notFound("Errand task not found.");

        const result = await telebirr.initiate({
          userId,
          purpose: "errand_escrow",
          referenceId: task.id,
          amountEtb: task.priceEtb,
          description: `Errand: ${task.title}`,
        });

        await withDb((db) => {
          const target = db.errandTasks.find((t) => t.id === task.id);
          if (target) {
            target.paymentId = result.payment.id;
            target.updatedAt = nowIso();
          }
        });

        return json(result);
      }

      return badRequest("purpose must be 'form_pdf' or 'errand_escrow'.");
    }

    if (body.action === "confirm") {
      if (!body.paymentId) return badRequest("paymentId is required.");
      const existing = await telebirr.getPayment(body.paymentId);
      if (!existing || existing.userId !== userId) {
        return notFound("Payment not found.");
      }

      const payment = await telebirr.confirm(body.paymentId);

      if (payment.purpose === "form_pdf") {
        await withDb((db) => {
          const session = db.formSessions.find(
            (s) => s.id === payment.referenceId
          );
          if (session) {
            session.status = "paid";
            session.updatedAt = nowIso();
          }
        });
      }

      return json({ payment });
    }

    return badRequest("action must be 'initiate' or 'confirm'.");
  });
}
