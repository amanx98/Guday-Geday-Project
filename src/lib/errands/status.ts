import type { ErrandStatus, PaymentStatus } from "@/types/app";

export type Tone = "brand" | "gold" | "danger" | "neutral";

export const ERRAND_STATUS: Record<
  ErrandStatus,
  { am: string; en: string; tone: Tone }
> = {
  open: { am: "ክፍት", en: "Open", tone: "gold" },
  accepted: { am: "ተቀብሏል", en: "Accepted", tone: "brand" },
  in_progress: { am: "በሂደት ላይ", en: "In progress", tone: "brand" },
  awaiting_confirmation: {
    am: "ማረጋገጫ ይጠበቃል",
    en: "Awaiting your confirmation",
    tone: "gold",
  },
  completed: { am: "ተጠናቋል", en: "Completed", tone: "brand" },
  cancelled: { am: "ተሰርዟል", en: "Cancelled", tone: "danger" },
};

export const PAYMENT_STATUS: Record<
  PaymentStatus,
  { am: string; en: string; tone: Tone }
> = {
  pending: { am: "ክፍያ ይጠበቃል", en: "Payment pending", tone: "gold" },
  held: { am: "ክፍያ ተይዟል", en: "Held in escrow", tone: "brand" },
  captured: { am: "ክፍያ ተለቋል", en: "Released", tone: "brand" },
  failed: { am: "ክፍያ አልተሳካም", en: "Failed", tone: "danger" },
  refunded: { am: "ተመላሽ ተደርጓል", en: "Refunded", tone: "neutral" },
};
