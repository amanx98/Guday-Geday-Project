import type { Lang } from "./kb";

/** Fields the document reader extracts and the e-form filler consumes. */
export interface ParsedFields {
  full_name_am?: string;
  full_name_en?: string;
  date_of_birth?: string;
  id_number?: string;
  sex?: string;
  address?: string;
  kebele?: string;
  woreda?: string;
  issue_date?: string;
  expiry_date?: string;
  phone?: string;
}

export interface DocumentFlag {
  severity: "info" | "warning";
  message_am: string;
  message_en: string;
}

export interface DocumentRecord {
  id: string;
  userId: string;
  fileName: string;
  mimeType: string;
  storagePath: string;
  ocrRaw: string;
  ocrEdited?: string;
  ocrProvider: string;
  docTypeId: string | null;
  docTypeLabelAm: string;
  docTypeLabelEn: string;
  summaryAm: string;
  summaryEn: string;
  flags: DocumentFlag[];
  parsedFields: ParsedFields;
  createdAt: string;
}

export type FormSessionStatus = "draft" | "awaiting_payment" | "paid";

export interface FormSession {
  id: string;
  userId: string;
  formId: string;
  values: Record<string, string>;
  status: FormSessionStatus;
  sourceDocumentId?: string;
  paymentId?: string;
  createdAt: string;
  updatedAt: string;
}

export type PaymentStatus = "pending" | "held" | "captured" | "failed" | "refunded";

export type PaymentPurpose = "form_pdf" | "errand_escrow";

export interface Payment {
  id: string;
  userId: string;
  purpose: PaymentPurpose;
  /** form session id or errand task id */
  referenceId: string;
  amountEtb: number;
  status: PaymentStatus;
  provider: "telebirr";
  providerRef: string;
  createdAt: string;
  updatedAt: string;
  mocked: boolean;
}

export type ErrandStatus =
  | "open"
  | "accepted"
  | "in_progress"
  | "awaiting_confirmation"
  | "completed"
  | "cancelled";

export interface ErrandTask {
  id: string;
  userId: string;
  title: string;
  description: string;
  kebeleOffice: string;
  serviceId?: string;
  priceEtb: number;
  status: ErrandStatus;
  runnerId?: string;
  runnerName?: string;
  contactPhone: string;
  documentIds: string[];
  formSessionIds: string[];
  paymentId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ErrandUpdate {
  id: string;
  taskId: string;
  status: ErrandStatus;
  note?: string;
  proofPath?: string;
  actor: "user" | "runner" | "system";
  createdAt: string;
}

export interface SmsLogEntry {
  id: string;
  to: string;
  message: string;
  mocked: boolean;
  createdAt: string;
}

export interface AssistantSource {
  id: string;
  kind: "service" | "document";
  labelAm: string;
  labelEn: string;
  score: number;
}

export interface AssistantAnswer {
  answer: string;
  lang: Lang;
  sources: AssistantSource[];
  grounded: boolean;
  provider: string;
}
