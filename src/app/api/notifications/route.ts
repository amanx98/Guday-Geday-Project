import { handle, json } from "@/lib/http";
import { queryDb } from "@/lib/db/store";

/** SMS outbox, so the demo can show what users and runners were notified of. */
export async function GET(): Promise<Response> {
  return handle(async () => {
    const messages = await queryDb((db) =>
      db.smsLog.slice(-20).reverse()
    );
    return json({ messages });
  });
}
