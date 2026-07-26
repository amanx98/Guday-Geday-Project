"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useLang } from "@/components/language-provider";
import { Button, Card, Notice, Spinner } from "@/components/ui";
import { apiGet } from "@/lib/client/api";
import { getForm } from "@/lib/forms/catalog";
import { getServiceById, resolveRequiredDocuments } from "@/lib/kb";
import type { FormSession } from "@/types/app";

/**
 * Print-ready rendering of the completed form.
 *
 * Printing from the browser (Save as PDF) rather than generating a PDF
 * server-side: Amharic in pdf-lib needs an embedded Ethiopic font, and the
 * browser already has one. The pdf-lib path is the upgrade once a real form
 * template and font file exist.
 */
export default function FormPrintPage() {
  const { t, lang } = useLang();
  const params = useParams<{ sessionId: string }>();
  const [session, setSession] = useState<FormSession | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiGet<{ session: FormSession }>(`/api/forms/${params.sessionId}`)
      .then((result) => setSession(result.session))
      .catch((cause) => setError((cause as Error).message));
  }, [params.sessionId]);

  if (error) return <Notice tone="danger">{error}</Notice>;
  if (!session) return <Spinner label={t("እየተጫነ...", "Loading...")} />;

  const form = getForm(session.formId);
  if (!form) return <Notice tone="danger">Unknown form.</Notice>;

  if (session.status !== "paid") {
    return (
      <div className="space-y-3">
        <Notice tone="gold">
          {t(
            "ቅጹን ለማተም መጀመሪያ ክፍያውን ማጠናቀቅ ያስፈልጋል።",
            "Complete the payment before printing this form."
          )}
        </Notice>
        <Link href={`/forms/${session.id}`}>
          <Button className="w-full">{t("ወደ ቅጹ ተመለስ", "Back to the form")}</Button>
        </Link>
      </div>
    );
  }

  const service = getServiceById(form.serviceId);
  const requiredDocs = service ? resolveRequiredDocuments(service) : [];
  const today = new Date().toLocaleDateString("en-GB");
  const reference = session.id.replace("form_", "").toUpperCase();

  return (
    <div className="space-y-4">
      <div className="no-print flex gap-2">
        <Link href={`/forms/${session.id}`} className="flex-1">
          <Button variant="secondary" className="w-full">
            {t("ተመለስ", "Back")}
          </Button>
        </Link>
        <Button className="flex-1" onClick={() => window.print()}>
          {t("አትም / PDF አስቀምጥ", "Print / Save as PDF")}
        </Button>
      </div>

      <div className="print-sheet rounded-2xl bg-white p-6 text-black shadow-lg">
        <div className="border-b-2 border-black pb-3 text-center">
          <p className="text-xs">{form.officeHeader_am}</p>
          <h1 className="mt-1 text-lg font-bold">{form.title_am}</h1>
          <p className="text-[11px]">{form.title_en}</p>
        </div>

        <div className="mt-3 flex justify-between text-[11px]">
          <span>
            ማጣቀሻ / Ref: <strong>{reference}</strong>
          </span>
          <span>
            ቀን / Date: <strong>{today}</strong>
          </span>
        </div>

        <table className="mt-4 w-full border-collapse text-[13px]">
          <tbody>
            {form.fields.map((field) => (
              <tr key={field.key} className="border-b border-black/30">
                <th className="w-2/5 py-2 pr-3 text-left align-top font-medium">
                  {field.label_am}
                  <span className="block text-[10px] font-normal">
                    {field.label_en}
                  </span>
                </th>
                <td className="py-2 align-top whitespace-pre-line">
                  {session.values[field.key] || "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {requiredDocs.length > 0 ? (
          <div className="mt-4 border border-black/40 p-3">
            <p className="text-[11px] font-bold">
              አባሪ ሰነዶች / Attached documents
            </p>
            <ul className="mt-1 space-y-0.5 text-[11px]">
              {requiredDocs.map((document) => (
                <li key={document.id}>
                  ☐ {document.name_am} — {document.name_en}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <p className="mt-4 text-[11px] leading-relaxed">
          {form.declaration_am}
        </p>

        <div className="mt-8 flex justify-between text-[11px]">
          <div className="w-2/5 border-t border-black pt-1 text-center">
            የአመልካች ፊርማ / Applicant signature
          </div>
          <div className="w-2/5 border-t border-black pt-1 text-center">
            ቀን / Date
          </div>
        </div>

        <div className="mt-8 border border-dashed border-black/50 p-3 text-[10px]">
          <p className="font-bold">ለቀበሌ ጽ/ቤት አገልግሎት ብቻ / For office use only</p>
          <div className="mt-4 flex justify-between">
            <span className="w-1/3 border-t border-black pt-1 text-center">
              የተቀባይ ፊርማ
            </span>
            <span className="w-1/3 border-t border-black pt-1 text-center">
              ማህተም
            </span>
          </div>
        </div>

        <p className="mt-4 text-center text-[9px] leading-relaxed">
          በ ጉዳይ ገዳይ የተዘጋጀ የማመልከቻ ቅጽ። ይህ በራሱ ይፋዊ ሰነድ አይደለም፤
          በቀበሌው ተፈርሞ ማህተም እስኪደረግበት ድረስ ተቀባይነት አይኖረውም። ክፍያና የሚፈጀው ጊዜ
          በየቀበሌው ይለያያል።
          <br />
          Prepared with Guday Geday. This is a request form, not an official
          document, until signed and stamped at the kebele office.
        </p>
      </div>

      <Card className="no-print">
        <p className="text-xs text-muted">
          {t(
            "በስልክ ላይ ካተሙት 'Save as PDF' ብለው አስቀምጠው በኋላ ማተም ይችላሉ። ቅጹ በኤሌክትሮኒክ ወደ ቀበሌ አይላክም።",
            "On a phone, choose 'Save as PDF' to keep a copy. The form is not sent to the kebele electronically."
          )}
        </p>
      </Card>
    </div>
  );
}
