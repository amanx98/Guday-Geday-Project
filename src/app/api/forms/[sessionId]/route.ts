import { handle, json, notFound } from "@/lib/http";
import { nowIso, queryDb, withDb } from "@/lib/db/store";
import { userIdFrom } from "@/lib/session";

interface RouteContext {
  params: Promise<{ sessionId: string }>;
}

export async function GET(
  request: Request,
  context: RouteContext
): Promise<Response> {
  return handle(async () => {
    const { sessionId } = await context.params;
    const userId = userIdFrom(request);
    const result = await queryDb((db) => {
      const session =
        db.formSessions.find((s) => s.id === sessionId && s.userId === userId) ??
        null;
      if (!session) return null;
      const payment = session.paymentId
        ? db.payments.find((p) => p.id === session.paymentId) ?? null
        : null;
      return { session, payment };
    });
    if (!result) return notFound("Form session not found.");
    return json(result);
  });
}

export async function PATCH(
  request: Request,
  context: RouteContext
): Promise<Response> {
  return handle(async () => {
    const { sessionId } = await context.params;
    const userId = userIdFrom(request);
    const body = (await request.json()) as {
      values?: Record<string, string>;
    };

    const session = await withDb((db) => {
      const found = db.formSessions.find(
        (s) => s.id === sessionId && s.userId === userId
      );
      if (!found) return null;
      if (body.values) {
        found.values = { ...found.values, ...body.values };
      }
      found.updatedAt = nowIso();
      return { ...found };
    });

    if (!session) return notFound("Form session not found.");
    return json({ session });
  });
}
