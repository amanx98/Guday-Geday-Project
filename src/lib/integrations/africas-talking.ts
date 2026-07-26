import { env, requireCredentials, useReal } from "@/lib/config";
import { newId, nowIso, withDb } from "@/lib/db/store";
import type { SmsLogEntry } from "@/types/app";

/**
 * SMS notifications (Africa's Talking).
 *
 * Every send is written to the smsLog collection in both modes, so the demo can
 * show what a runner or user would have received without any credentials.
 */
export async function sendSms(
  to: string,
  message: string
): Promise<SmsLogEntry> {
  const mocked = !useReal.sms;

  if (!mocked) {
    requireCredentials("Africa's Talking", {
      AFRICAS_TALKING_USERNAME: env.sms.username,
      AFRICAS_TALKING_API_KEY: env.sms.apiKey,
    });

    const body = new URLSearchParams({
      username: env.sms.username,
      to,
      message,
      from: env.sms.senderId,
    });

    const response = await fetch(
      "https://api.africastalking.com/version1/messaging",
      {
        method: "POST",
        headers: {
          apiKey: env.sms.apiKey,
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
        },
        body,
      }
    );

    if (!response.ok) {
      throw new Error(
        `Africa's Talking returned ${response.status}: ${await response.text()}`
      );
    }
  }

  const entry: SmsLogEntry = {
    id: newId("sms"),
    to,
    message,
    mocked,
    createdAt: nowIso(),
  };

  await withDb((db) => {
    db.smsLog.push(entry);
  });

  return entry;
}
