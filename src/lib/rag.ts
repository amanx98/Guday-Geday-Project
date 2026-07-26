import {
  getKnowledgeBase,
  resolveRequiredDocuments,
  servicesRequiringDocument,
} from "./kb";
import type { KbDocument, KbService, Lang } from "@/types/kb";
import type { AssistantSource } from "@/types/app";

/**
 * Retrieval over the kebele knowledge base.
 *
 * The whole point of this layer is that answers are assembled from KB fields
 * instead of generated freely: wrong document lists and invented fees are the
 * failure mode we cannot ship. Retrieval is lexical (alias phrases + token
 * overlap + substring matching) rather than embedding-based, because the KB is
 * small, the alias lists were written for exactly this, and it works offline
 * with no API key.
 */

const PUNCTUATION =
  /[.,!?;:"'`\u2018\u2019\u201c\u201d()[\]{}/\\+*&^%$#@~<>|=_\-\u2013\u2014\u1360\u1361\u1362\u1363\u1364\u1365\u1366\u1367\u1368]/g;

const STOPWORDS = new Set([
  // English
  "how", "do", "does", "did", "i", "a", "an", "the", "my", "me", "you", "your",
  "what", "which", "who", "when", "where", "why", "is", "are", "was", "were",
  "be", "to", "for", "of", "and", "or", "in", "on", "at", "it", "that", "this",
  "can", "could", "should", "would", "will", "want", "need", "get", "getting",
  "got", "have", "has", "there", "please", "tell", "about", "from", "with",
  "if", "so", "am", "then", "now", "any", "some",
  // Amharic function words
  "ነው", "ናት", "ናቸው", "እና", "ወይም", "ላይ", "ውስጥ", "ምን", "እንዴት", "ማን", "የት",
  "ነኝ", "ልችል", "እችላለሁ", "አለ", "አለኝ", "ግን", "ወደ", "ስለ", "ነው?", "እባክህ",
  "እባክሽ", "እባክዎ",
]);

function normalize(input: string): string {
  return input
    .toLowerCase()
    .replace(PUNCTUATION, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenize(input: string): string[] {
  return normalize(input)
    .split(" ")
    .filter((token) => token.length >= 2 && !STOPWORDS.has(token));
}

export interface KbChunk {
  id: string;
  kind: "service" | "document";
  service?: KbService;
  document?: KbDocument;
  labelAm: string;
  labelEn: string;
  /** Normalized alias/name phrases, matched as whole phrases. */
  aliasPhrases: string[];
  /** Tokens from names and aliases — strong signal. */
  primaryTerms: Set<string>;
  /** Tokens from steps, related documents, notes — weak signal. */
  secondaryTerms: Set<string>;
}

let cachedChunks: KbChunk[] | null = null;

function buildChunks(): KbChunk[] {
  const kb = getKnowledgeBase();
  const chunks: KbChunk[] = [];

  for (const service of kb.services) {
    const primaryPhrases = [
      service.service_en,
      service.service_am,
      ...service.aliases_en,
      ...service.aliases_am,
    ];
    const requiredDocs = resolveRequiredDocuments(service);
    const secondaryText = [
      service.category.replace(/_/g, " "),
      ...service.typical_steps,
      ...service.common_questions,
      ...requiredDocs.flatMap((d) => [d.name_en, d.name_am]),
    ];

    chunks.push({
      id: service.id,
      kind: "service",
      service,
      labelAm: service.service_am,
      labelEn: service.service_en,
      aliasPhrases: primaryPhrases.map(normalize).filter(Boolean),
      primaryTerms: new Set(primaryPhrases.flatMap(tokenize)),
      secondaryTerms: new Set(secondaryText.flatMap(tokenize)),
    });
  }

  for (const doc of kb.documents) {
    const primaryPhrases = [
      doc.name_en,
      doc.name_am,
      ...doc.aliases_en,
      ...doc.aliases_am,
    ];
    const secondaryText = [
      doc.description,
      doc.issued_by,
      doc.notes ?? "",
      doc.typical_validity ?? "",
    ];

    chunks.push({
      id: doc.id,
      kind: "document",
      document: doc,
      labelAm: doc.name_am,
      labelEn: doc.name_en,
      aliasPhrases: primaryPhrases.map(normalize).filter(Boolean),
      primaryTerms: new Set(primaryPhrases.flatMap(tokenize)),
      secondaryTerms: new Set(secondaryText.flatMap(tokenize)),
    });
  }

  return chunks;
}

function getChunks(): KbChunk[] {
  if (!cachedChunks) cachedChunks = buildChunks();
  return cachedChunks;
}

function substringHit(token: string, terms: Set<string>): boolean {
  for (const term of terms) {
    if (term.length < 4) continue;
    if (term.includes(token) || token.includes(term)) return true;
  }
  return false;
}

export interface RetrievalHit {
  chunk: KbChunk;
  score: number;
  matchedTerms: string[];
}

const MIN_SCORE = 3;

function scoreChunk(
  queryNorm: string,
  tokens: string[],
  chunk: KbChunk
): { score: number; matched: string[] } {
  let score = 0;
  const matched = new Set<string>();

  for (const phrase of chunk.aliasPhrases) {
    if (phrase.length < 3) continue;
    if (queryNorm.includes(phrase)) {
      // Longer alias matches are more specific, so weight by length.
      score += 10 + Math.min(phrase.length / 10, 4);
      matched.add(phrase);
    } else if (queryNorm.length >= 4 && phrase.includes(queryNorm)) {
      score += 6;
      matched.add(phrase);
    }
  }

  for (const token of tokens) {
    if (chunk.primaryTerms.has(token)) {
      score += 3;
      matched.add(token);
      continue;
    }
    if (chunk.secondaryTerms.has(token)) {
      score += 1;
      matched.add(token);
      continue;
    }
    if (token.length >= 4) {
      if (substringHit(token, chunk.primaryTerms)) {
        score += 1.5;
        matched.add(token);
      } else if (substringHit(token, chunk.secondaryTerms)) {
        score += 0.5;
        matched.add(token);
      }
    }
  }

  // A service answer is more actionable than a bare document description, so
  // break near-ties in favour of services.
  if (chunk.kind === "service" && score > 0) score += 0.5;

  return { score, matched: [...matched] };
}

export function retrieve(query: string, limit = 3): RetrievalHit[] {
  const queryNorm = normalize(query);
  if (!queryNorm) return [];
  const tokens = tokenize(query);

  return getChunks()
    .map((chunk) => {
      const { score, matched } = scoreChunk(queryNorm, tokens, chunk);
      return { chunk, score, matchedTerms: matched };
    })
    .filter((hit) => hit.score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/** Guess which KB document an OCR blob corresponds to. */
export function matchDocumentType(text: string): {
  document: KbDocument | null;
  score: number;
} {
  const queryNorm = normalize(text);
  const tokens = tokenize(text);
  let best: { document: KbDocument | null; score: number } = {
    document: null,
    score: 0,
  };

  for (const chunk of getChunks()) {
    if (chunk.kind !== "document" || !chunk.document) continue;
    let { score } = scoreChunk(queryNorm, tokens, chunk);

    // A document normally prints its own title. Weighting the exact title
    // separates, say, a residence letter that merely cites an ID number from an
    // actual ID card.
    const titles = [chunk.document.name_am, chunk.document.name_en].map(normalize);
    if (titles.some((title) => title.length >= 4 && queryNorm.includes(title))) {
      score += 8;
    }

    if (score > best.score) best = { document: chunk.document, score };
  }

  return best.score >= MIN_SCORE ? best : { document: null, score: best.score };
}

/** Context block handed to the model. Everything it may state must be in here. */
export function renderChunkContext(chunk: KbChunk): string {
  if (chunk.kind === "service" && chunk.service) {
    const service = chunk.service;
    const docs = resolveRequiredDocuments(service);
    return [
      `SERVICE_ID: ${service.id}`,
      `SERVICE (EN): ${service.service_en}`,
      `SERVICE (AM): ${service.service_am}`,
      `CATEGORY: ${service.category}`,
      "REQUIRED DOCUMENTS:",
      ...docs.map(
        (d) => `  - ${d.name_en} / ${d.name_am} (issued by: ${d.issued_by})`
      ),
      "TYPICAL STEPS:",
      ...service.typical_steps.map((step, i) => `  ${i + 1}. ${step}`),
      "COMMON QUESTIONS:",
      ...service.common_questions.map((q) => `  - ${q}`),
      "FEE: not recorded in the knowledge base. Fees vary by kebele and change periodically.",
      "PROCESSING TIME: not recorded in the knowledge base unless stated in the steps above.",
    ].join("\n");
  }

  const doc = chunk.document!;
  const usedBy = servicesRequiringDocument(doc.id);
  return [
    `DOCUMENT_ID: ${doc.id}`,
    `DOCUMENT (EN): ${doc.name_en}`,
    `DOCUMENT (AM): ${doc.name_am}`,
    `ISSUED BY: ${doc.issued_by}`,
    `DESCRIPTION: ${doc.description}`,
    doc.typical_validity ? `TYPICAL VALIDITY: ${doc.typical_validity}` : "",
    doc.notes ? `NOTES: ${doc.notes}` : "",
    usedBy.length > 0
      ? `REQUIRED FOR: ${usedBy.map((s) => s.service_en).join("; ")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export function buildContext(hits: RetrievalHit[]): string {
  if (hits.length === 0) return "";
  return hits
    .map((hit, i) => `--- CONTEXT ${i + 1} ---\n${renderChunkContext(hit.chunk)}`)
    .join("\n\n");
}

export function hitsToSources(hits: RetrievalHit[]): AssistantSource[] {
  return hits.map((hit) => ({
    id: hit.chunk.id,
    kind: hit.chunk.kind,
    labelAm: hit.chunk.labelAm,
    labelEn: hit.chunk.labelEn,
    score: Math.round(hit.score * 10) / 10,
  }));
}

const FEE_CAVEAT = {
  am: "ማስታወሻ፦ የክፍያ መጠንና የሚፈጀው ጊዜ በየቀበሌው ይለያያል፤ ከመሄድዎ በፊት በስልክ ወይም በቦታው ያረጋግጡ።",
  en: "Note: the fee and processing time vary by kebele and change periodically — confirm the current amount at the office before you go.",
};

const NO_ANSWER = {
  am: "ይቅርታ፣ በእውቀት መሠረቴ ውስጥ ለዚህ ጥያቄ የተረጋገጠ መልስ አላገኘሁም። ስለዚህ መገመት አልፈልግም። ጥያቄዎን በሌላ አገላለጽ ይሞክሩ ወይም ወደ ቀበሌ ጽ/ቤትዎ ይሂዱ።",
  en: "I could not find a verified answer for that in my knowledge base, and I will not guess. Try rephrasing the question, or ask at your kebele office.",
};

/**
 * Deterministic answer assembled purely from retrieved KB fields.
 *
 * Used as the mocked model response, and as the fallback if a live model call
 * fails — so the assistant degrades to "correct but plain" rather than silent.
 */
export function buildGroundedAnswer(hits: RetrievalHit[], lang: Lang): string {
  if (hits.length === 0) return NO_ANSWER[lang];

  const top = hits[0];
  const lines: string[] = [];

  if (top.chunk.kind === "service" && top.chunk.service) {
    const service = top.chunk.service;
    const docs = resolveRequiredDocuments(service);
    const name = lang === "am" ? service.service_am : service.service_en;

    lines.push(
      lang === "am"
        ? `ስለ "${name}" የሚከተለው መረጃ አለ።`
        : `Here is what I have on "${name}".`
    );
    lines.push("");
    lines.push(lang === "am" ? "የሚያስፈልጉ ሰነዶች፦" : "Documents you need:");
    docs.forEach((doc, i) => {
      const docName = lang === "am" ? doc.name_am : doc.name_en;
      lines.push(`${i + 1}. ${docName} — ${doc.issued_by}`);
    });
    lines.push("");
    lines.push(lang === "am" ? "ደረጃዎች፦" : "Steps:");
    service.typical_steps.forEach((step, i) => {
      lines.push(`${i + 1}. ${step}`);
    });
    lines.push("");
    lines.push(FEE_CAVEAT[lang]);
  } else if (top.chunk.document) {
    const doc = top.chunk.document;
    const name = lang === "am" ? doc.name_am : doc.name_en;
    const usedBy = servicesRequiringDocument(doc.id);

    lines.push(`${name} — ${doc.description}`);
    lines.push(
      lang === "am"
        ? `የሚሰጠው፦ ${doc.issued_by}`
        : `Issued by: ${doc.issued_by}`
    );
    if (doc.typical_validity) {
      lines.push(
        lang === "am"
          ? `የአገልግሎት ጊዜ፦ ${doc.typical_validity}`
          : `Typical validity: ${doc.typical_validity}`
      );
    }
    if (doc.notes) lines.push(doc.notes);
    if (usedBy.length > 0) {
      lines.push("");
      lines.push(
        lang === "am"
          ? "ይህ ሰነድ ለሚከተሉት አገልግሎቶች ያስፈልጋል፦"
          : "This document is required for:"
      );
      usedBy.slice(0, 5).forEach((s) => {
        lines.push(`- ${lang === "am" ? s.service_am : s.service_en}`);
      });
    }
  }

  const related = hits.slice(1).filter((h) => h.chunk.kind === "service");
  if (related.length > 0) {
    lines.push("");
    lines.push(lang === "am" ? "ተዛማጅ አገልግሎቶች፦" : "Related services:");
    related.forEach((h) => {
      lines.push(`- ${lang === "am" ? h.chunk.labelAm : h.chunk.labelEn}`);
    });
  }

  return lines.join("\n");
}

export function noAnswerText(lang: Lang): string {
  return NO_ANSWER[lang];
}
