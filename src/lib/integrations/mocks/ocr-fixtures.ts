/**
 * OCR fixtures used while Google Vision is switched off.
 *
 * These are deliberately imperfect — mixed Amharic/Latin, an unreadable field,
 * a blank signature line — because the reader's job is to cope with noisy phone
 * photos, and a clean fixture would hide that.
 */

export interface OcrFixture {
  key: string;
  labelEn: string;
  /** Substrings in the uploaded file name that select this fixture. */
  fileNameHints: string[];
  text: string;
}

export const OCR_FIXTURES: OcrFixture[] = [
  {
    key: "national_id",
    labelEn: "Resident ID card",
    fileNameHints: ["id", "menawecha", "metawekia", "card"],
    text: `የኢትዮጵያ ፌደራላዊ ዲሞክራሲያዊ ሪፐብሊክ
FEDERAL DEMOCRATIC REPUBLIC OF ETHIOPIA
አዲስ አበባ ከተማ አስተዳደር
የነዋሪነት መታወቂያ / RESIDENT ID CARD

ስም / Name: አበበ ከበደ ታደሰ
Name (Latin): Abebe Kebede Tadesse
የትውልድ ቀን / Date of Birth: 12/04/1988
ጾታ / Sex: ወንድ / Male
ክፍለ ከተማ / Sub City: ቦሌ
ወረዳ / Woreda: 03
ቀበሌ / Kebele: 08
የቤት ቁጥር / House No: 412
የመታወቂያ ቁጥር / ID No: AA-03-0842176
የተሰጠበት ቀን / Issue Date: 15/09/2021
የሚያበቃበት ቀን / Expiry Date: 14/09/2026
ስልክ / Phone: 09112233__
የሰጪው መስሪያ ቤት ማህተም`,
  },
  {
    key: "residence_letter",
    labelEn: "Residence certificate letter",
    fileNameHints: ["residence", "letter", "debdabe", "maregagecha"],
    text: `አዲስ አበባ ከተማ አስተዳደር
ቦሌ ክፍለ ከተማ ወረዳ 03 ቀበሌ 08
የቀበሌ አስተዳደር ጽ/ቤት

የመኖሪያ ማረጋገጫ ደብዳቤ

ቁጥር፦ ወ03/ቀ08/1245/2026
ቀን፦ 20/06/2026

ለሚመለከተው ሁሉ

ወ/ሮ ትዕግስት አለሙ በቀለ በዚህ ቀበሌ ወረዳ 03 ቀበሌ 08 የቤት ቁጥር 412 ውስጥ
ነዋሪ መሆናቸውን እናረጋግጣለን። ይህ ደብዳቤ ለባንክ አገልግሎት እንዲረዳቸው የተሰጠ ነው።

የመታወቂያ ቁጥር፦ AA-03-0731902
ፊርማ፦ ______________
የቀበሌው ሥራ አስኪያጅ
ማህተም፦ (አልታየም)`,
  },
  {
    key: "birth_certificate",
    labelEn: "Birth certificate",
    fileNameHints: ["birth", "lidet", "certificate"],
    text: `የኢትዮጵያ ፌደራላዊ ዲሞክራሲያዊ ሪፐብሊክ
የወሳኝ ኩነት ምዝገባ ኤጀንሲ
የልደት ሰርተፍኬት / BIRTH CERTIFICATE

የምዝገባ ቁጥር / Registration No: BC-AA-2019-004512
የልጁ ስም / Child's Name: ሳሙኤል አበበ ከበደ
የተወለደበት ቀን / Date of Birth: 03/11/2019
የተወለደበት ቦታ / Place of Birth: አዲስ አበባ, ቦሌ
ጾታ / Sex: ወንድ / Male
የአባት ስም / Father's Name: አበበ ከበደ ታደሰ
የእናት ስም / Mother's Name: ትዕግስት አለሙ በቀለ
የተመዘገበበት ቀን / Date of Registration: 28/11/2019
ፊርማ እና ማህተም / Signature and Seal: ተፈርሟል`,
  },
];

let cursor = 0;

export function pickFixture(fileName: string): OcrFixture {
  const lower = fileName.toLowerCase();

  // Longest matching hint wins: short hints like "id" are substrings of longer
  // words ("residence" contains "id"), so first-match would pick wrongly.
  let best: { fixture: OcrFixture; hintLength: number } | null = null;
  for (const fixture of OCR_FIXTURES) {
    for (const hint of fixture.fileNameHints) {
      if (!lower.includes(hint)) continue;
      if (!best || hint.length > best.hintLength) {
        best = { fixture, hintLength: hint.length };
      }
    }
  }
  if (best) return best.fixture;

  const fallback = OCR_FIXTURES[cursor % OCR_FIXTURES.length];
  cursor += 1;
  return fallback;
}
