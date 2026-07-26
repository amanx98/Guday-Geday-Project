export interface KbMeta {
  name: string;
  version: string;
  language_note: string;
  translation_status: string;
  schema_note: string;
}

export interface KbDocument {
  id: string;
  name_en: string;
  name_am: string;
  aliases_en: string[];
  aliases_am: string[];
  issued_by: string;
  description: string;
  typical_validity?: string;
  notes?: string;
}

export interface KbService {
  id: string;
  service_en: string;
  service_am: string;
  category: string;
  aliases_en: string[];
  aliases_am: string[];
  required_documents: string[];
  typical_steps: string[];
  common_questions: string[];
}

export interface KnowledgeBase {
  meta: KbMeta;
  documents: KbDocument[];
  services: KbService[];
}

export type Lang = "am" | "en";
