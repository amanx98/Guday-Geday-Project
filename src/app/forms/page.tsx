"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useLang } from "@/components/language-provider";
import { Badge, Button, Card, Notice, PageHeader } from "@/components/ui";
import { apiGet, apiSend } from "@/lib/client/api";
import { FORMS, getForm } from "@/lib/forms/catalog";
import { getServiceById, resolveRequiredDocuments } from "@/lib/kb";
import type { DocumentRecord, FormSession } from "@/types/app";

const STATUS_LABELS: Record<
  FormSession["status"],
  { am: string; en: string; tone: "neutral" | "gold" | "brand" }
> = {
  draft: { am: "ረቂቅ", en: "Draft", tone: "neutral" },
  awaiting_payment: { am: "ክፍያ ይጠበቃል", en: "Awaiting payment", tone: "gold" },
  paid: { am: "ተከፍሏል", en: "Paid", tone: "brand" },
};

function FormsInner() {
  const { t, lang } = useLang();
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedDocId = searchParams.get("doc");

  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [sessions, setSessions] = useState<FormSession[]>([]);
  const [sourceDocumentId, setSourceDocumentId] = useState<string>(
    preselectedDocId ?? ""
  );
  const [creating, setCreating] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiGet<{ documents: DocumentRecord[] }>("/api/reader")
      .then((result) => {
        setDocuments(result.documents);
        if (!preselectedDocId && result.documents.length > 0) {
          setSourceDocumentId(result.documents[0].id);
        }
      })
      .catch(() => undefined);

    apiGet<{ sessions: FormSession[] }>("/api/forms")
      .then((result) => setSessions(result.sessions))
      .catch(() => undefined);
  }, [preselectedDocId]);

  async function startForm(formId: string) {
    setCreating(formId);
    setError(null);
    try {
      const result = await apiSend<{ session: FormSession }>(
        "/api/forms",
        "POST",
        { formId, sourceDocumentId: sourceDocumentId || undefined }
      );
      router.push(`/forms/${result.session.id}`);
    } catch (cause) {
      setError((cause as Error).message);
      setCreating(null);
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={t("ቅጽ መሙላት", "E-form filler")}
        subtitle={t(
          "የቀበሌ ቅጾችን ከቤትዎ ሙሉ፤ አትመው ይዘው ይሂዱ። ቅጹ በኤሌክትሮኒክ አይላክም።",
          "Fill kebele forms at home and take the printout with you. Forms are not submitted electronically."
        )}
        badge={<Badge tone="gold">{t("የሚከፈልበት", "Paid")}</Badge>}
      />

      {documents.length > 0 ? (
        <Card>
          <p className="text-[11px] uppercase tracking-wider text-muted">
            {t("መረጃ የሚወሰድበት ሰነድ", "Prefill from a document")}
          </p>
          <select
            value={sourceDocumentId}
            onChange={(event) => setSourceDocumentId(event.target.value)}
            className="mt-2 w-full rounded-xl border border-line bg-surface-2 px-3 py-3 text-sm"
          >
            <option value="">{t("ምንም — በእጅ እሞላለሁ", "None — I'll type it")}</option>
            {documents.map((document) => (
              <option key={document.id} value={document.id}>
                {lang === "am"
                  ? document.docTypeLabelAm
                  : document.docTypeLabelEn}
                {document.parsedFields.full_name_am
                  ? ` — ${document.parsedFields.full_name_am}`
                  : ""}
              </option>
            ))}
          </select>
        </Card>
      ) : (
        <Notice tone="gold">
          {t(
            "ሰነድ ካልነበረም ቅጹን በእጅ መሙላት ይችላሉ። ሰነድ ካነበቡ በኋላ የተገኘው መረጃ በራሱ ይሞላል፤ ባዶ የቀረውን በኋላ ይሙሉ።",
            "You can fill forms by hand even without a scanned document. If you scanned one, whatever was found will prefill — complete anything still empty later."
          )}
        </Notice>
      )}

      {error ? <Notice tone="danger">{error}</Notice> : null}

      <div className="space-y-3">
        {FORMS.map((form) => {
          const service = getServiceById(form.serviceId);
          const requiredDocs = service ? resolveRequiredDocuments(service) : [];
          return (
            <Card key={form.id}>
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-base font-medium">
                  {lang === "am" ? form.title_am : form.title_en}
                </h2>
                <Badge tone="gold">{form.priceEtb} ETB</Badge>
              </div>

              {requiredDocs.length > 0 ? (
                <div className="mt-3">
                  <p className="text-[11px] uppercase tracking-wider text-muted">
                    {t("ይዘው መሄድ ያለብዎት", "Bring with you")}
                  </p>
                  <ul className="mt-1 space-y-1 text-xs text-muted">
                    {requiredDocs.map((document) => (
                      <li key={document.id}>
                        • {lang === "am" ? document.name_am : document.name_en}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <Button
                onClick={() => startForm(form.id)}
                disabled={creating !== null}
                className="mt-3 w-full"
              >
                {creating === form.id
                  ? t("እየተከፈተ...", "Opening...")
                  : t("መሙላት ጀምር", "Start filling")}
              </Button>
            </Card>
          );
        })}
      </div>

      {sessions.length > 0 ? (
        <Card>
          <p className="text-[11px] uppercase tracking-wider text-muted">
            {t("የቀድሞ ቅጾች", "Your forms")}
          </p>
          <ul className="mt-2 divide-y divide-line">
            {sessions.map((session) => {
              const form = getForm(session.formId);
              const status = STATUS_LABELS[session.status];
              return (
                <li key={session.id}>
                  <Link
                    href={`/forms/${session.id}`}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <span className="text-sm">
                      {form
                        ? lang === "am"
                          ? form.title_am
                          : form.title_en
                        : session.formId}
                    </span>
                    <Badge tone={status.tone}>
                      {lang === "am" ? status.am : status.en}
                    </Badge>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}

export default function FormsPage() {
  return (
    <Suspense fallback={null}>
      <FormsInner />
    </Suspense>
  );
}
