import { env, requireCredentials, useReal } from "@/lib/config";
import { newId, nowIso, queryDb, withDb } from "@/lib/db/store";
import type { Payment, PaymentPurpose } from "@/types/app";

/**
 * Telebirr payments.
 *
 * The state machine runs identically in mock and live mode:
 *
 *   initiate -> pending
 *   confirm  -> captured        (one-off charge, e.g. form PDF)
 *            -> held           (errand escrow: money reserved, not released)
 *   capture  -> captured        (user confirmed the errand was done)
 *   refund   -> refunded
 *
 * Only the network call differs, so switching to live keys does not change any
 * caller or any UI state.
 */

export interface InitiateInput {
  userId: string;
  purpose: PaymentPurpose;
  referenceId: string;
  amountEtb: number;
  description: string;
}

export interface InitiateResult {
  payment: Payment;
  /** Live mode returns a Telebirr checkout URL; mock mode pays in-app. */
  checkoutUrl: string | null;
}

export async function initiate(input: InitiateInput): Promise<InitiateResult> {
  const mocked = !useReal.telebirr;
  let providerRef = `MOCK-TB-${Date.now().toString(36).toUpperCase()}`;
  let checkoutUrl: string | null = null;

  if (!mocked) {
    requireCredentials("Telebirr", {
      TELEBIRR_BASE_URL: env.telebirr.baseUrl,
      TELEBIRR_APP_ID: env.telebirr.appId,
      TELEBIRR_APP_KEY: env.telebirr.appKey,
      TELEBIRR_SHORT_CODE: env.telebirr.shortCode,
    });

    // Telebirr's web checkout expects a signed pre-order. The signing scheme and
    // exact field names come from the merchant onboarding pack; verify them
    // against the version of the API your merchant account is issued for.
    const response = await fetch(
      `${env.telebirr.baseUrl.replace(/\/$/, "")}/payment/v1/merchant/preOrder`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-App-Key": env.telebirr.appKey,
        },
        body: JSON.stringify({
          appId: env.telebirr.appId,
          shortCode: env.telebirr.shortCode,
          nonce: newId("nonce"),
          timestamp: Date.now().toString(),
          notifyUrl: `${process.env.APP_BASE_URL ?? ""}/api/payments/telebirr/callback`,
          outTradeNo: input.referenceId,
          totalAmount: input.amountEtb.toFixed(2),
          subject: input.description,
        }),
      }
    );

    if (!response.ok) {
      throw new Error(
        `Telebirr pre-order failed with ${response.status}: ${await response.text()}`
      );
    }

    const payload = (await response.json()) as {
      biz_content?: { prepay_id?: string; toPayUrl?: string };
    };
    providerRef = payload.biz_content?.prepay_id ?? newId("tb");
    checkoutUrl = payload.biz_content?.toPayUrl ?? null;
  }

  const payment: Payment = {
    id: newId("pay"),
    userId: input.userId,
    purpose: input.purpose,
    referenceId: input.referenceId,
    amountEtb: input.amountEtb,
    status: "pending",
    provider: "telebirr",
    providerRef,
    createdAt: nowIso(),
    updatedAt: nowIso(),
    mocked,
  };

  await withDb((db) => {
    db.payments.push(payment);
  });

  return { payment, checkoutUrl };
}

async function transition(
  paymentId: string,
  next: Payment["status"],
  allowedFrom: Payment["status"][]
): Promise<Payment> {
  return withDb((db) => {
    const payment = db.payments.find((p) => p.id === paymentId);
    if (!payment) throw new Error(`Unknown payment ${paymentId}`);
    if (!allowedFrom.includes(payment.status)) {
      throw new Error(
        `Payment ${paymentId} is ${payment.status}; cannot move to ${next}`
      );
    }
    payment.status = next;
    payment.updatedAt = nowIso();
    return { ...payment };
  });
}

/** The payer completed the charge. Escrow payments land in `held`. */
export async function confirm(paymentId: string): Promise<Payment> {
  const payment = await getPayment(paymentId);
  if (!payment) throw new Error(`Unknown payment ${paymentId}`);
  const next = payment.purpose === "errand_escrow" ? "held" : "captured";
  return transition(paymentId, next, ["pending"]);
}

/** Release held escrow to the runner after the user confirms completion. */
export async function capture(paymentId: string): Promise<Payment> {
  return transition(paymentId, "captured", ["held"]);
}

export async function refund(paymentId: string): Promise<Payment> {
  return transition(paymentId, "refunded", ["held", "captured", "pending"]);
}

export async function getPayment(paymentId: string): Promise<Payment | null> {
  return queryDb(
    (db) => db.payments.find((p) => p.id === paymentId) ?? null
  );
}

export async function findPaymentByReference(
  referenceId: string
): Promise<Payment | null> {
  return queryDb((db) => {
    const matches = db.payments.filter((p) => p.referenceId === referenceId);
    return matches[matches.length - 1] ?? null;
  });
}
