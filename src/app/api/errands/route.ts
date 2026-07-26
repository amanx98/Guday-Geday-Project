import { badRequest, handle, json } from "@/lib/http";
import { newId, nowIso, queryDb, withDb } from "@/lib/db/store";
import { getRunner } from "@/lib/errands/runners";
import { userIdFrom } from "@/lib/session";
import type { ErrandTask, ErrandUpdate, Payment } from "@/types/app";

export interface HydratedTask extends ErrandTask {
  payment: Payment | null;
  updates: ErrandUpdate[];
}

export async function GET(request: Request): Promise<Response> {
  return handle(async () => {
    const userId = userIdFrom(request);
    const url = new URL(request.url);
    const scope = url.searchParams.get("scope") ?? "mine";
    const runnerId = url.searchParams.get("runnerId") ?? "";

    const tasks = await queryDb((db) => {
      const hydrate = (task: ErrandTask): HydratedTask => ({
        ...task,
        payment: task.paymentId
          ? db.payments.find((p) => p.id === task.paymentId) ?? null
          : null,
        updates: db.errandUpdates
          .filter((update) => update.taskId === task.id)
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
      });

      if (scope === "runner") {
        return db.errandTasks
          .map(hydrate)
          .filter((task) => {
            if (task.runnerId) return task.runnerId === runnerId;
            // Unassigned work is only offered once the escrow is actually funded.
            return task.status === "open" && task.payment?.status === "held";
          })
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      }

      return db.errandTasks
        .filter((task) => task.userId === userId)
        .map(hydrate)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    });

    return json({ tasks });
  });
}

export async function POST(request: Request): Promise<Response> {
  return handle(async () => {
    const userId = userIdFrom(request);
    const body = (await request.json()) as {
      title?: string;
      description?: string;
      kebeleOffice?: string;
      serviceId?: string;
      priceEtb?: number;
      contactPhone?: string;
      documentIds?: string[];
      formSessionIds?: string[];
    };

    const title = (body.title ?? "").trim();
    const kebeleOffice = (body.kebeleOffice ?? "").trim();
    const contactPhone = (body.contactPhone ?? "").trim();
    const priceEtb = Number(body.priceEtb ?? 0);

    if (!title) return badRequest("A task title is required.");
    if (!kebeleOffice) return badRequest("The kebele office is required.");
    if (!/^0\d{9}$/.test(contactPhone)) {
      return badRequest("Enter a 10-digit phone number starting with 0.");
    }
    if (!Number.isFinite(priceEtb) || priceEtb < 50 || priceEtb > 5000) {
      return badRequest("Set a price between 50 and 5000 ETB.");
    }

    const task: ErrandTask = {
      id: newId("task"),
      userId,
      title,
      description: (body.description ?? "").trim(),
      kebeleOffice,
      serviceId: body.serviceId,
      priceEtb: Math.round(priceEtb),
      status: "open",
      contactPhone,
      documentIds: Array.isArray(body.documentIds) ? body.documentIds : [],
      formSessionIds: Array.isArray(body.formSessionIds)
        ? body.formSessionIds
        : [],
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };

    const update: ErrandUpdate = {
      id: newId("upd"),
      taskId: task.id,
      status: "open",
      note: "ተግባሩ ተመዝግቧል። ክፍያው ከተያዘ በኋላ ለአስፈጻሚዎች ይታያል።",
      actor: "user",
      createdAt: nowIso(),
    };

    await withDb((db) => {
      db.errandTasks.push(task);
      db.errandUpdates.push(update);
    });

    return json({ task, runnerPoolSize: 3, sampleRunner: getRunner("runner_dawit") });
  });
}
