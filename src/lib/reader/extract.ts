import type { DocumentFlag, ParsedFields } from "@/types/app";

/**
 * Pulls structured fields out of OCR text so the e-form filler can prefill.
 *
 * Label-driven regexes rather than a model call: the labels on kebele documents
 * are fixed strings, and a deterministic extractor cannot hallucinate an ID
 * number. Anything unreadable is left undefined and surfaced as a flag instead
 * of being guessed.
 *
 * Dates are read as Gregorian dd/mm/yyyy. Ethiopian-calendar conversion is out
 * of scope for the MVP, so a document printed in EC will show its raw value.
 */

const ETHIOPIC = /[\u1200-\u137F]/;
const UNREADABLE = /_{2,}|\?{2,}/;

function lines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function valueAfterLabel(line: string): string {
  const idx = line.search(/[:\uFF1A\u1366]/);
  if (idx === -1) return "";
  return line
    .slice(idx + 1)
    .replace(/^[:\uFF1A\u1366\s]+/, "")
    .trim();
}

function findLines(text: string, labels: RegExp): string[] {
  return lines(text).filter((line) => labels.test(line));
}

function firstValue(text: string, labels: RegExp): string | undefined {
  for (const line of findLines(text, labels)) {
    const value = valueAfterLabel(line);
    if (value && !UNREADABLE.test(value)) return value;
  }
  return undefined;
}

const DATE_PATTERN = /(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/;

function firstDate(text: string, labels: RegExp): string | undefined {
  for (const line of findLines(text, labels)) {
    const match = DATE_PATTERN.exec(line);
    if (match) return match[0];
  }
  return undefined;
}

export function parseDmy(value: string): Date | null {
  const match = DATE_PATTERN.exec(value);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  let year = Number(match[3]);
  if (year < 100) year += 2000;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  return Number.isNaN(date.getTime()) ? null : date;
}

const LABELS = {
  name: /(^|[\s\/])(ስም|Name)\b|የልጁ ስም|Child's Name/i,
  latinName: /Name \(Latin\)|Latin Name/i,
  dob: /የትውልድ ቀን|Date of Birth|DOB/i,
  idNumber: /የመታወቂያ ቁጥር|ID No|ID Number|መታወቂያ ቁጥር/i,
  sex: /ጾታ|Sex|Gender/i,
  kebele: /ቀበሌ|Kebele/i,
  woreda: /ወረዳ|Woreda/i,
  house: /የቤት ቁጥር|House No/i,
  subcity: /ክፍለ ከተማ|Sub City|SubCity/i,
  issueDate: /የተሰጠበት ቀን|Issue Date|የተመዘገበበት ቀን|Date of Registration/i,
  expiryDate: /የሚያበቃበት ቀን|Expiry Date|Valid Until/i,
  phone: /ስልክ|Phone|Tel\b/i,
  signature: /ፊርማ|Signature/i,
  stamp: /ማህተም|Seal|Stamp/i,
} as const;

export function extractFields(text: string): ParsedFields {
  const fields: ParsedFields = {};

  for (const line of findLines(text, LABELS.name)) {
    if (LABELS.latinName.test(line)) continue;
    const value = valueAfterLabel(line);
    if (!value || UNREADABLE.test(value)) continue;
    if (ETHIOPIC.test(value)) {
      fields.full_name_am ??= value;
    } else {
      fields.full_name_en ??= value;
    }
  }

  const latin = firstValue(text, LABELS.latinName);
  if (latin) fields.full_name_en ??= latin;

  fields.date_of_birth = firstDate(text, LABELS.dob);
  fields.issue_date = firstDate(text, LABELS.issueDate);
  fields.expiry_date = firstDate(text, LABELS.expiryDate);

  const idNumber = firstValue(text, LABELS.idNumber);
  if (idNumber) {
    const match = /([A-Z]{0,3}[-\/]?\d[\dA-Z\-\/]{3,})/i.exec(idNumber);
    fields.id_number = match ? match[1] : idNumber;
  }

  const sex = firstValue(text, LABELS.sex);
  if (sex) fields.sex = sex;

  const kebele = firstValue(text, LABELS.kebele);
  if (kebele) fields.kebele = kebele.split(/\s+/)[0];

  const woreda = firstValue(text, LABELS.woreda);
  if (woreda) fields.woreda = woreda.split(/\s+/)[0];

  const phone = firstValue(text, LABELS.phone);
  if (phone) {
    const digits = phone.replace(/[^\d+]/g, "");
    if (digits.length >= 9) fields.phone = digits;
  }

  const houseNo = firstValue(text, LABELS.house);
  const subcity = firstValue(text, LABELS.subcity);
  const addressParts = [
    subcity ? `${subcity}` : "",
    fields.woreda ? `ወረዳ ${fields.woreda}` : "",
    fields.kebele ? `ቀበሌ ${fields.kebele}` : "",
    houseNo ? `የቤት ቁጥር ${houseNo}` : "",
  ].filter(Boolean);
  if (addressParts.length > 0) fields.address = addressParts.join(", ");

  return fields;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const EXPIRY_WARNING_DAYS = 90;

export function buildFlags(
  text: string,
  fields: ParsedFields,
  now = new Date()
): DocumentFlag[] {
  const flags: DocumentFlag[] = [];

  if (fields.expiry_date) {
    const expiry = parseDmy(fields.expiry_date);
    if (expiry) {
      const days = Math.round((expiry.getTime() - now.getTime()) / DAY_MS);
      if (days < 0) {
        flags.push({
          severity: "warning",
          message_am: `ሰነዱ ${fields.expiry_date} ላይ አገልግሎቱ አብቅቷል። እድሳት ያስፈልጋል።`,
          message_en: `This document expired on ${fields.expiry_date}. It needs renewal.`,
        });
      } else if (days <= EXPIRY_WARNING_DAYS) {
        flags.push({
          severity: "warning",
          message_am: `ሰነዱ በ${days} ቀናት ውስጥ (${fields.expiry_date}) ያበቃል። አስቀድመው ያድሱ።`,
          message_en: `This document expires in ${days} days (${fields.expiry_date}). Renew early.`,
        });
      }
    }
  }

  const signatureLines = findLines(text, LABELS.signature);
  const missingSignature = signatureLines.some(
    (line) => UNREADABLE.test(line) || valueAfterLabel(line) === ""
  );
  if (missingSignature) {
    flags.push({
      severity: "warning",
      message_am: "የፊርማ ቦታው ባዶ ይመስላል። በቀበሌው እንዲፈረም ያረጋግጡ።",
      message_en: "The signature line looks blank. Have it signed at the kebele.",
    });
  }

  const stampLines = findLines(text, LABELS.stamp);
  const missingStamp = stampLines.some((line) =>
    /አልታየም|not visible|missing/i.test(line)
  );
  if (missingStamp) {
    flags.push({
      severity: "warning",
      message_am: "ማህተም አልታየም። ሰነዱ ያለ ማህተም ተቀባይነት ላይኖረው ይችላል።",
      message_en: "No stamp detected. The document may not be accepted unstamped.",
    });
  }

  if (UNREADABLE.test(text)) {
    flags.push({
      severity: "info",
      message_am:
        "ጥቂት ቦታዎች በደንብ አልተነበቡም። ከታች ያለውን ጽሑፍ አስተካክለው ማረም ይችላሉ።",
      message_en:
        "Some parts were not read clearly. You can correct the extracted text below.",
    });
  }

  if (!fields.id_number) {
    flags.push({
      severity: "info",
      message_am: "የመታወቂያ ቁጥር አልተገኘም። ቅጽ ሲሞሉ በእጅ ማስገባት ያስፈልጋል።",
      message_en: "No ID number found. You will need to type it into forms manually.",
    });
  }

  return flags;
}
