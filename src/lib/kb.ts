import kbJson from "../../data/kebele_services_kb.json";
import type {
  KbDocument,
  KbService,
  KnowledgeBase,
  Lang,
} from "@/types/kb";

const kb = kbJson as KnowledgeBase;

export function getKnowledgeBase(): KnowledgeBase {
  return kb;
}

export function getServices(): KbService[] {
  return kb.services;
}

export function getDocuments(): KbDocument[] {
  return kb.documents;
}

export function getServiceById(id: string): KbService | undefined {
  return kb.services.find((s) => s.id === id);
}

export function getDocumentById(id: string): KbDocument | undefined {
  return kb.documents.find((d) => d.id === id);
}

export function resolveRequiredDocuments(service: KbService): KbDocument[] {
  return service.required_documents
    .map((id) => getDocumentById(id))
    .filter((d): d is KbDocument => Boolean(d));
}

/** Services that list the given document as a requirement. */
export function servicesRequiringDocument(documentId: string): KbService[] {
  return kb.services.filter((s) => s.required_documents.includes(documentId));
}

export function serviceLabel(service: KbService, lang: Lang): string {
  return lang === "am" ? service.service_am : service.service_en;
}

export function documentLabel(doc: KbDocument, lang: Lang): string {
  return lang === "am" ? doc.name_am : doc.name_en;
}

export const CATEGORY_LABELS: Record<string, { am: string; en: string }> = {
  identity: { am: "መታወቂያ", en: "Identity" },
  residency: { am: "የመኖሪያ አገልግሎት", en: "Residency" },
  family: { am: "ቤተሰብ", en: "Family" },
  vital_records: { am: "የወሳኝ ኩነት ምዝገባ", en: "Vital records" },
  business: { am: "ንግድ", en: "Business" },
  land_property: { am: "መሬትና ንብረት", en: "Land & property" },
  social_support: { am: "የማህበራዊ ድጋፍ", en: "Social support" },
  verification: { am: "ማረጋገጫ", en: "Verification" },
  records_correction: { am: "የመዝገብ ማስተካከያ", en: "Records correction" },
  financial_support: { am: "የገንዘብ ድጋፍ", en: "Financial support" },
};

export function categoryLabel(category: string, lang: Lang): string {
  const entry = CATEGORY_LABELS[category];
  if (!entry) return category.replace(/_/g, " ");
  return lang === "am" ? entry.am : entry.en;
}
