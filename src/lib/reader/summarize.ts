import { servicesRequiringDocument } from "@/lib/kb";
import type { DocumentFlag, ParsedFields } from "@/types/app";
import type { KbDocument } from "@/types/kb";

/**
 * Deterministic document summary built only from the extracted fields and the
 * knowledge base entry. Used as the mocked model response and as the fallback
 * if a live Addis AI call fails.
 */
export function buildDeterministicSummary(input: {
  document: KbDocument | null;
  fields: ParsedFields;
  flags: DocumentFlag[];
}): { summaryAm: string; summaryEn: string } {
  const { document, fields, flags } = input;

  const amLines: string[] = [];
  const enLines: string[] = [];

  if (document) {
    amLines.push(`ይህ ሰነድ "${document.name_am}" ነው። ${document.description}`);
    enLines.push(`This document is a "${document.name_en}". ${document.description}`);
  } else {
    amLines.push(
      "የሰነዱን ዓይነት በእርግጠኝነት ለይቼ አላወቅሁም። ከታች ያለውን የተነበበ ጽሑፍ ይመልከቱ።"
    );
    enLines.push(
      "I could not confidently identify the document type. Review the extracted text below."
    );
  }

  const readable: { am: string; en: string; value: string }[] = [
    { am: "ስም", en: "Name", value: fields.full_name_am ?? fields.full_name_en ?? "" },
    { am: "የመታወቂያ ቁጥር", en: "ID number", value: fields.id_number ?? "" },
    { am: "የትውልድ ቀን", en: "Date of birth", value: fields.date_of_birth ?? "" },
    { am: "አድራሻ", en: "Address", value: fields.address ?? "" },
    { am: "የተሰጠበት ቀን", en: "Issued", value: fields.issue_date ?? "" },
    { am: "የሚያበቃበት ቀን", en: "Expires", value: fields.expiry_date ?? "" },
  ].filter((row) => row.value);

  if (readable.length > 0) {
    amLines.push("");
    amLines.push("በሰነዱ ላይ የተገኘ መረጃ፦");
    enLines.push("");
    enLines.push("Details found on the document:");
    for (const row of readable) {
      amLines.push(`- ${row.am}፦ ${row.value}`);
      enLines.push(`- ${row.en}: ${row.value}`);
    }
  }

  if (flags.length > 0) {
    amLines.push("");
    enLines.push("");
    for (const flag of flags) {
      amLines.push(`ትኩረት፦ ${flag.message_am}`);
      enLines.push(`Attention: ${flag.message_en}`);
    }
  }

  if (document) {
    const services = servicesRequiringDocument(document.id);
    if (services.length > 0) {
      amLines.push("");
      amLines.push("ይህን ሰነድ ይዘው ሊጠቀሙባቸው የሚችሉ አገልግሎቶች፦");
      enLines.push("");
      enLines.push("Services this document can be used for:");
      for (const service of services.slice(0, 4)) {
        amLines.push(`- ${service.service_am}`);
        enLines.push(`- ${service.service_en}`);
      }
    }
  }

  return { summaryAm: amLines.join("\n"), summaryEn: enLines.join("\n") };
}
