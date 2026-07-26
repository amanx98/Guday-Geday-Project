import {
  ALLOWED_UPLOAD_TYPES,
  badRequest,
  handle,
  json,
  MAX_UPLOAD_BYTES,
  notFound,
} from "@/lib/http";
import { newId, nowIso, queryDb, saveUpload, withDb } from "@/lib/db/store";
import { getRunner } from "@/lib/errands/runners";
import { sendSms } from "@/lib/integrations/africas-talking";
import * as telebirr from "@/lib/integrations/telebirr";
import { userIdFrom } from "@/lib/session";
import type { ErrandStatus, ErrandUpdate } from "@/types/app";

interface RouteContext {
  params: Promise<{ taskId: string }>;
}

type Action = "accept" | "start" | "complete" | "confirm" | "cancel";

interface ParsedRequest {
  action: Action | "";
  note: string;
  runnerId: string;
  proofPath?: string;
}

async function parseRequest(request: Request): Promise<ParsedRequest> {
  const contentType = request.headers.get("content-type") ?? "";

  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    let proofPath: string | undefined;
    const proof = form.get("proof");

    if (proof instanceof File && proof.size > 0) {
      if (proof.size > MAX_UPLOAD_BYTES) {
        throw new Error("Proof photo is larger than 10MB.");
      }
      if (proof.type && !ALLOWED_UPLOAD_TYPES.includes(proof.type)) {
        throw new Error(`Unsupported proof file type ${proof.type}.`);
      }
      proofPath = await saveUpload(
        proof.name || "proof",
        new Uint8Array(await proof.arrayBuffer())
      );
    }

    return {
      action: String(form.get("action") ?? "") as Action | "",
      note: String(form.get("note") ?? ""),
      runnerId: String(form.get("runnerId") ?? ""),
      proofPath,
    };
  }

  const body = (await request.json()) as Partial<ParsedRequest>;
  return {
    action: (body.action ?? "") as Action | "",
    note: body.note ?? "",
    runnerId: body.runnerId ?? "",
  };
}

export async function GET(
  _request: Request,
  context: RouteContext
): Promise<Response> {
  return handle(async () => {
    const { taskId } = await context.params;
    const result = await queryDb((db) => {
      const task = db.errandTasks.find((t) => t.id === taskId);
      if (!task) return null;
      return {
        task,
        payment: task.paymentId
          ? db.payments.find((p) => p.id === task.paymentId) ?? null
          : null,
        updates: db.errandUpdates
          .filter((update) => update.taskId === taskId)
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
        documents: db.documents.filter((doc) =>
          task.documentIds.includes(doc.id)
        ),
        formSessions: db.formSessions.filter((session) =>
          task.formSessionIds.includes(session.id)
        ),
      };
    });

    if (!result) return notFound("Errand task not found.");
    return json(result);
  });
}

/**
 * Errand state machine.
 *
 * Telebirr and SMS calls happen outside the database lock: the store serializes
 * read-modify-write cycles, and those helpers take the same lock internally.
 */
export async function PATCH(
  request: Request,
  context: RouteContext
): Promise<Response> {
  return handle(async () => {
    const { taskId } = await context.params;
    const userId = userIdFrom(request);
    const { action, note, runnerId, proofPath } = await parseRequest(request);

    const loaded = await queryDb((db) => {
      const task = db.errandTasks.find((t) => t.id === taskId) ?? null;
      if (!task) return null;
      const payment = task.paymentId
        ? db.payments.find((p) => p.id === task.paymentId) ?? null
        : null;
      return { task, payment };
    });

    if (!loaded) return notFound("Errand task not found.");
    const { task, payment } = loaded;

    let nextStatus: ErrandStatus;
    let actor: ErrandUpdate["actor"] = "user";
    let noteText = note.trim();
    const smsQueue: { to: string; message: string }[] = [];
    let assignedRunnerName: string | undefined;

    switch (action) {
      case "accept": {
        const runner = getRunner(runnerId);
        if (!runner) return badRequest("Unknown runner.");
        if (task.status !== "open") {
          return badRequest(`Task is already ${task.status}.`);
        }
        if (payment?.status !== "held") {
          return badRequest(
            "The escrow payment is not funded yet, so this task cannot be accepted."
          );
        }
        nextStatus = "accepted";
        actor = "runner";
        assignedRunnerName = runner.name;
        noteText = noteText || `${runner.name} ተግባሩን ተቀብሏል።`;
        smsQueue.push({
          to: task.contactPhone,
          message: `ጉዳይ ገዳይ: ${runner.name} (${runner.phone}) ተግባርዎን "${task.title}" ተቀብሏል።`,
        });
        break;
      }

      case "start": {
        if (task.status !== "accepted") {
          return badRequest("Only an accepted task can be started.");
        }
        if (task.runnerId !== runnerId) {
          return badRequest("This task is assigned to another runner.");
        }
        nextStatus = "in_progress";
        actor = "runner";
        noteText = noteText || "አስፈጻሚው ወደ ቀበሌ ጽ/ቤት ሄዷል።";
        break;
      }

      case "complete": {
        if (task.status !== "in_progress") {
          return badRequest("Only a task in progress can be completed.");
        }
        if (task.runnerId !== runnerId) {
          return badRequest("This task is assigned to another runner.");
        }
        nextStatus = "awaiting_confirmation";
        actor = "runner";
        noteText = noteText || "ተግባሩ ተጠናቋል። የተጠቃሚ ማረጋገጫ ይጠበቃል።";
        smsQueue.push({
          to: task.contactPhone,
          message: `ጉዳይ ገዳይ: ተግባርዎ "${task.title}" ተጠናቋል። በመተግበሪያው ላይ አረጋግጠው ክፍያውን ይልቀቁ።`,
        });
        break;
      }

      case "confirm": {
        if (task.userId !== userId) {
          return badRequest("Only the person who posted the task can confirm it.");
        }
        if (task.status !== "awaiting_confirmation") {
          return badRequest("The runner has not marked this task as done yet.");
        }
        if (!payment) return badRequest("This task has no payment to release.");
        await telebirr.capture(payment.id);
        nextStatus = "completed";
        noteText = noteText || "ተጠቃሚው አረጋግጧል። ክፍያው ተለቋል።";
        if (task.runnerId) {
          const runner = getRunner(task.runnerId);
          if (runner) {
            smsQueue.push({
              to: runner.phone,
              message: `ጉዳይ ገዳይ: ክፍያ ${task.priceEtb} ብር ለ"${task.title}" ተለቋል።`,
            });
          }
        }
        break;
      }

      case "cancel": {
        if (task.userId !== userId) {
          return badRequest("Only the person who posted the task can cancel it.");
        }
        if (task.status !== "open") {
          return badRequest("A task can only be cancelled before a runner accepts it.");
        }
        if (payment && payment.status !== "refunded") {
          await telebirr.refund(payment.id);
        }
        nextStatus = "cancelled";
        noteText = noteText || "ተግባሩ ተሰርዟል። ክፍያው ተመላሽ ተደርጓል።";
        break;
      }

      default:
        return badRequest(
          "action must be accept, start, complete, confirm or cancel."
        );
    }

    for (const sms of smsQueue) {
      await sendSms(sms.to, sms.message);
    }

    const updated = await withDb((db) => {
      const target = db.errandTasks.find((t) => t.id === taskId);
      if (!target) return null;
      target.status = nextStatus;
      target.updatedAt = nowIso();
      if (action === "accept") {
        target.runnerId = runnerId;
        target.runnerName = assignedRunnerName;
      }

      const update: ErrandUpdate = {
        id: newId("upd"),
        taskId,
        status: nextStatus,
        note: noteText,
        proofPath,
        actor,
        createdAt: nowIso(),
      };
      db.errandUpdates.push(update);

      return {
        task: { ...target },
        update,
      };
    });

    if (!updated) return notFound("Errand task not found.");
    return json(updated);
  });
}
