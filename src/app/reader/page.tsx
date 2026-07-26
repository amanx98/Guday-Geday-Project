"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CameraCapture } from "@/components/camera-capture";
import { useLang } from "@/components/language-provider";
import {
  Badge,
  Button,
  Card,
  Notice,
  PageHeader,
  Spinner,
  inputClass,
} from "@/components/ui";
import { apiGet, apiSend, apiUpload } from "@/lib/client/api";
import type { DocumentRecord, ParsedFields } from "@/types/app";

const FIELD_LABELS: { key: keyof ParsedFields; am: string; en: string }[] = [
  { key: "full_name_am", am: "ስም", en: "Name" },
  { key: "full_name_en", am: "ስም (ላቲን)", en: "Name (Latin)" },
  { key: "id_number", am: "የመታወቂያ ቁጥር", en: "ID number" },
  { key: "date_of_birth", am: "የትውልድ ቀን", en: "Date of birth" },
  { key: "sex", am: "ጾታ", en: "Sex" },
  { key: "address", am: "አድራሻ", en: "Address" },
  { key: "issue_date", am: "የተሰጠበት ቀን", en: "Issued" },
  { key: "expiry_date", am: "የሚያበቃበት ቀን", en: "Expires" },
  { key: "phone", am: "ስልክ", en: "Phone" },
];

export default function ReaderPage() {
  const { t, lang } = useLang();
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [active, setActive] = useState<DocumentRecord | null>(null);
  const [draftText, setDraftText] = useState("");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    apiGet<{ documents: DocumentRecord[] }>("/api/reader")
      .then((result) => setDocuments(result.documents))
      .catch((cause) => setError((cause as Error).message));
  }, []);

  function openDocument(document: DocumentRecord) {
    setActive(document);
    setDraftText(document.ocrEdited ?? document.ocrRaw);
  }

  async function handleUpload(file: File) {
    setUploading(true);
    setError(null);
    setWarning(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const result = await apiUpload<{
        document: DocumentRecord;
        warning?: string;
      }>("/api/reader", "POST", form);
      setDocuments((prev) => [result.document, ...prev]);
      openDocument(result.document);
      if (result.warning) setWarning(result.warning);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function saveCorrection() {
    if (!active) return;
    setSaving(true);
    setError(null);
    try {
      const result = await apiSend<{ document: DocumentRecord }>(
        `/api/reader/${active.id}`,
        "PATCH",
        { ocrEdited: draftText }
      );
      setActive(result.document);
      setDocuments((prev) =>
        prev.map((doc) => (doc.id === result.document.id ? result.document : doc))
      );
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const parsedRows = active
    ? FIELD_LABELS.filter((row) => active.parsedFields[row.key])
    : [];

  return (
    <div className="space-y-4">
      <PageHeader
        title={t("ሰነድ አንባቢ", "Document reader")}
        subtitle={t(
          "የመታወቂያ፣ የደብዳቤ ወይም የሰርተፍኬት ፎቶ ይላኩ። ምን እንደሆነ በአማርኛ እነግርዎታለሁ።",
          "Send a photo of an ID, letter or certificate and get it explained in plain Amharic."
        )}
        badge={<Badge tone="brand">{t("ነጻ", "Free")}</Badge>}
      />

      <Card>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,application/pdf"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void handleUpload(file);
          }}
        />
        <div className="grid gap-2 sm:grid-cols-2">
          <Button
            onClick={() => setCameraOpen(true)}
            disabled={uploading}
            className="w-full"
          >
            {t("ፎቶ አንሳ", "Take photo")}
          </Button>
          <Button
            variant="secondary"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="w-full"
          >
            {uploading
              ? t("እየተነበበ ነው...", "Reading...")
              : t("ፋይል ምረጥ", "Choose file")}
          </Button>
        </div>
        <p className="mt-2 text-center text-xs text-muted">
          {t(
            "ካሜራ ወይም JPEG/PNG/PDF — እስከ 10MB",
            "Camera or JPEG/PNG/PDF — up to 10MB"
          )}
        </p>
        {uploading ? (
          <div className="mt-3 flex justify-center">
            <Spinner label={t("ጽሑፍ እየወጣ ነው", "Extracting text")} />
          </div>
        ) : null}
      </Card>

      <CameraCapture
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={(file) => void handleUpload(file)}
      />

      {error ? <Notice tone="danger">{error}</Notice> : null}
      {warning ? <Notice tone="gold">{warning}</Notice> : null}

      {active ? (
        <>
          <Card>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-muted">
                  {t("የሰነድ ዓይነት", "Document type")}
                </p>
                <h2 className="mt-1 text-base font-medium">
                  {lang === "am" ? active.docTypeLabelAm : active.docTypeLabelEn}
                </h2>
              </div>
              <Badge tone={active.docTypeId ? "brand" : "gold"}>
                {active.docTypeId
                  ? t("ተለይቷል", "Identified")
                  : t("አልታወቀም", "Unknown")}
              </Badge>
            </div>

            <p className="mt-3 whitespace-pre-line text-sm">
              {lang === "am" ? active.summaryAm : active.summaryEn}
            </p>
          </Card>

          {active.flags.length > 0 ? (
            <div className="space-y-2">
              {active.flags.map((flag, index) => (
                <Notice
                  key={index}
                  tone={flag.severity === "warning" ? "danger" : "gold"}
                >
                  {lang === "am" ? flag.message_am : flag.message_en}
                </Notice>
              ))}
            </div>
          ) : null}

          {FIELD_LABELS.length - parsedRows.length > 0 ? (
            <Notice tone="gold">
              {t(
                "ከሰነዱ ሁሉም መረጃ አልተነበበም። ቅጽ መሙላት ይችላሉ — ባዶ የቀሩትን ቦታዎች በኋላ በእጅ ይሙሉ።",
                "Some details were missing from the scan. You can still fill a form — complete any empty fields later by hand."
              )}
            </Notice>
          ) : null}

          {parsedRows.length > 0 ? (
            <Card>
              <p className="text-[11px] uppercase tracking-wider text-muted">
                {t("የተወጣ መረጃ", "Extracted details")}
              </p>
              <dl className="mt-2 divide-y divide-line text-sm">
                {parsedRows.map((row) => (
                  <div key={row.key} className="flex gap-3 py-2">
                    <dt className="w-32 shrink-0 text-muted">
                      {lang === "am" ? row.am : row.en}
                    </dt>
                    <dd>{active.parsedFields[row.key]}</dd>
                  </div>
                ))}
              </dl>
            </Card>
          ) : (
            <Notice>
              {t(
                "የሚታወቅ መረጃ አልተወጣም። ቅጹን በእጅ መሙላት ይችላሉ።",
                "No structured details were extracted. You can still fill the form by hand."
              )}
            </Notice>
          )}

          <Link href={`/forms?doc=${active.id}`} className="block">
            <Button className="w-full">
              {t("ቅጽ መሙላት ጀምር", "Start filling a form")}
            </Button>
          </Link>

          <Card>
            <p className="text-[11px] uppercase tracking-wider text-muted">
              {t("የተነበበው ጽሑፍ", "Extracted text")}
            </p>
            <p className="mt-1 text-xs text-muted">
              {t(
                "ስህተት ካለ አስተካክለው ያስቀምጡ። ቅጽ ሲሞሉ የሚውለው ይህ የተስተካከለ ጽሑፍ ነው።",
                "Correct any mistakes and save. Forms are filled from this corrected text."
              )}
            </p>
            <textarea
              value={draftText}
              onChange={(event) => setDraftText(event.target.value)}
              rows={10}
              className={inputClass("mt-2 font-mono text-xs leading-relaxed")}
            />
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="text-[11px] text-muted">
                {active.ocrProvider.startsWith("mock")
                  ? t("የሙከራ OCR", "Mock OCR")
                  : active.ocrProvider}
              </span>
              <Button
                onClick={saveCorrection}
                disabled={
                  saving || draftText === (active.ocrEdited ?? active.ocrRaw)
                }
              >
                {saving ? t("እያስቀመጥኩ...", "Saving...") : t("አስቀምጥ", "Save")}
              </Button>
            </div>
          </Card>
        </>
      ) : null}

      {documents.length > 0 ? (
        <Card>
          <p className="text-[11px] uppercase tracking-wider text-muted">
            {t("የቀድሞ ሰነዶች", "Earlier documents")}
          </p>
          <ul className="mt-2 divide-y divide-line">
            {documents.map((document) => (
              <li key={document.id}>
                <button
                  type="button"
                  onClick={() => openDocument(document)}
                  className="flex w-full items-center justify-between gap-3 py-3 text-left"
                >
                  <span className="text-sm">
                    {lang === "am"
                      ? document.docTypeLabelAm
                      : document.docTypeLabelEn}
                  </span>
                  <span className="text-[11px] text-muted">
                    {new Date(document.createdAt).toLocaleDateString()}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}
