"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useLang } from "@/components/language-provider";
import {
  Badge,
  Button,
  Card,
  Notice,
  PageHeader,
  Spinner,
} from "@/components/ui";
import { apiGet, apiSend } from "@/lib/client/api";
import { getRunner } from "@/lib/errands/runners";
import { ERRAND_STATUS, PAYMENT_STATUS } from "@/lib/errands/status";
import { getForm } from "@/lib/forms/catalog";
import type {
  DocumentRecord,
  ErrandTask,
  ErrandUpdate,
  FormSession,
  Payment,
} from "@/types/app";

interface TaskDetail {
  task: ErrandTask;
  payment: Payment | null;
  updates: ErrandUpdate[];
  documents: DocumentRecord[];
  formSessions: FormSession[];
}

export default function ErrandDetailPage() {
  const { t, lang } = useLang();
  const params = useParams<{ taskId: string }>();
  const [detail, setDetail] = useState<TaskDetail | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await apiGet<TaskDetail>(`/api/errands/${params.taskId}`);
    setDetail(result);
  }, [params.taskId]);

  useEffect(() => {
    load().catch((cause) => setError((cause as Error).message));
  }, [load]);

  async function act(action: "confirm" | "cancel") {
    setBusy(true);
    setError(null);
    try {
      await apiSend(`/api/errands/${params.taskId}`, "PATCH", { action });
      await load();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (error && !detail) return <Notice tone="danger">{error}</Notice>;
  if (!detail) return <Spinner label={t("እየተጫነ...", "Loading...")} />;

  const { task, payment, updates, documents, formSessions } = detail;
  const status = ERRAND_STATUS[task.status];
  const runner = task.runnerId ? getRunner(task.runnerId) : undefined;

  return (
    <div className="space-y-4">
      <PageHeader
        title={task.title}
        subtitle={task.kebeleOffice}
        badge={
          <Badge tone={status.tone}>
            {lang === "am" ? status.am : status.en}
          </Badge>
        }
      />

      {error ? <Notice tone="danger">{error}</Notice> : null}

      <Card>
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted">{t("ክፍያ", "Payment")}</span>
          <span className="font-medium">{task.priceEtb} ETB</span>
        </div>
        {payment ? (
          <div className="mt-2 flex items-center justify-between text-sm">
            <span className="text-muted">{t("የክፍያ ሁኔታ", "Payment status")}</span>
            <Badge tone={PAYMENT_STATUS[payment.status].tone}>
              {lang === "am"
                ? PAYMENT_STATUS[payment.status].am
                : PAYMENT_STATUS[payment.status].en}
            </Badge>
          </div>
        ) : null}
        {task.description ? (
          <p className="mt-3 whitespace-pre-line text-sm">{task.description}</p>
        ) : null}
      </Card>

      {runner ? (
        <Card>
          <p className="text-[11px] uppercase tracking-wider text-muted">
            {t("አስፈጻሚ", "Runner")}
          </p>
          <p className="mt-1 text-sm font-medium">{runner.name}</p>
          <a href={`tel:${runner.phone}`} className="text-sm text-brand">
            {runner.phone}
          </a>
          <p className="mt-1 text-xs text-muted">
            {t("የተረጋገጠበት ቀን", "Vetted on")}: {runner.vettedOn}
          </p>
        </Card>
      ) : null}

      {documents.length > 0 || formSessions.length > 0 ? (
        <Card>
          <p className="text-[11px] uppercase tracking-wider text-muted">
            {t("የተያዙ ሰነዶች", "Attached")}
          </p>
          <ul className="mt-2 space-y-2 text-sm">
            {documents.map((document) => (
              <li key={document.id} className="flex items-center justify-between gap-2">
                <span>
                  {lang === "am"
                    ? document.docTypeLabelAm
                    : document.docTypeLabelEn}
                </span>
                <a
                  href={`/api/files/${document.storagePath}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs text-brand underline"
                >
                  {t("ክፈት", "Open")}
                </a>
              </li>
            ))}
            {formSessions.map((session) => {
              const form = getForm(session.formId);
              return (
                <li key={session.id} className="flex items-center justify-between gap-2">
                  <span>
                    {form
                      ? lang === "am"
                        ? form.title_am
                        : form.title_en
                      : session.formId}
                  </span>
                  <Link
                    href={`/forms/${session.id}/print`}
                    className="text-xs text-brand underline"
                  >
                    {t("ቅጹን አትም", "Print")}
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      ) : null}

      <Card>
        <p className="text-[11px] uppercase tracking-wider text-muted">
          {t("የሂደት ታሪክ", "Timeline")}
        </p>
        <ol className="mt-3 space-y-4">
          {updates.map((update) => {
            const updateStatus = ERRAND_STATUS[update.status];
            return (
              <li key={update.id} className="flex gap-3">
                <span className="mt-1.5 size-2 shrink-0 rounded-full bg-brand" />
                <div className="flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium">
                      {lang === "am" ? updateStatus.am : updateStatus.en}
                    </span>
                    <span className="text-[11px] text-muted">
                      {new Date(update.createdAt).toLocaleString()}
                    </span>
                  </div>
                  {update.note ? (
                    <p className="mt-0.5 text-sm text-muted">{update.note}</p>
                  ) : null}
                  {update.proofPath ? (
                    <a
                      href={`/api/files/${update.proofPath}`}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-2 block"
                    >
                      <img
                        src={`/api/files/${update.proofPath}`}
                        alt={t("የማረጋገጫ ፎቶ", "Proof photo")}
                        className="max-h-48 rounded-xl border border-line object-cover"
                      />
                    </a>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      </Card>

      {task.status === "awaiting_confirmation" ? (
        <Card>
          <p className="text-sm">
            {t(
              "አስፈጻሚው ተግባሩን አጠናቅቋል። ካረጋገጡ በኋላ ክፍያው ይለቀቃል።",
              "The runner marked this done. Confirming releases the held payment."
            )}
          </p>
          <Button
            className="mt-3 w-full"
            onClick={() => act("confirm")}
            disabled={busy}
          >
            {busy
              ? t("እየተረጋገጠ...", "Confirming...")
              : t("ተጠናቋል — ክፍያ ልቀቅ", "Confirm and release payment")}
          </Button>
        </Card>
      ) : null}

      {task.status === "open" ? (
        <Button variant="danger" className="w-full" onClick={() => act("cancel")} >
          {t("ተግባሩን ሰርዝ እና ገንዘብ መልስ", "Cancel task and refund")}
        </Button>
      ) : null}
    </div>
  );
}
