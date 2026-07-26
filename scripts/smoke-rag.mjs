/**
 * Lightweight check that the knowledge base loads and the alias-based retrieval
 * finds the right services for the demo questions. Run with:
 *
 *   node scripts/smoke-rag.mjs
 *
 * Does not need Next.js or any installed dependencies.
 */

import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const kb = JSON.parse(
  readFileSync(join(root, "data", "kebele_services_kb.json"), "utf8")
);

const STOPWORDS = new Set([
  "how", "do", "i", "a", "an", "the", "my", "me", "what", "is", "are", "to",
  "for", "of", "and", "or", "in", "on", "get", "can", "need", "want",
]);

function normalize(input) {
  return input
    .toLowerCase()
    .replace(/[.,!?;:"'`()[\]{}]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenize(input) {
  return normalize(input)
    .split(" ")
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
}

function scoreService(query, service) {
  const queryNorm = normalize(query);
  const tokens = tokenize(query);
  const phrases = [
    service.service_en,
    service.service_am,
    ...service.aliases_en,
    ...service.aliases_am,
  ].map(normalize);

  let score = 0;
  for (const phrase of phrases) {
    if (phrase.length >= 3 && queryNorm.includes(phrase)) {
      score += 10 + Math.min(phrase.length / 10, 4);
    }
  }
  const terms = new Set(phrases.flatMap((p) => p.split(" ").filter(Boolean)));
  for (const token of tokens) {
    if (terms.has(token)) score += 3;
  }
  return score;
}

function retrieve(query) {
  return kb.services
    .map((service) => ({ service, score: scoreService(query, service) }))
    .filter((hit) => hit.score >= 3)
    .sort((a, b) => b.score - a.score);
}

const cases = [
  ["I lost my ID", "svc_id_replacement_lost"],
  ["renew my ID", "svc_id_renewal"],
  ["proof of address", "svc_residence_certificate"],
  ["I moved to a new house", "svc_change_of_address"],
  ["get birth certificate", "svc_birth_registration"],
  ["family document", "svc_family_certificate"],
];

let failed = 0;
console.log(
  `KB v${kb.meta.version}: ${kb.services.length} services, ${kb.documents.length} documents\n`
);

for (const [query, expectedId] of cases) {
  const hits = retrieve(query);
  const top = hits[0]?.service.id;
  const ok = top === expectedId;
  if (!ok) failed += 1;
  console.log(
    `${ok ? "OK" : "FAIL"}  "${query}" -> ${top ?? "(none)"}` +
      (ok ? "" : ` (expected ${expectedId})`)
  );
}

console.log(
  failed === 0
    ? `\nAll ${cases.length} retrieval cases passed.`
    : `\n${failed}/${cases.length} cases failed.`
);
process.exit(failed === 0 ? 0 : 1);
