"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useLang } from "@/components/language-provider";
import {
  Badge,
  Button,
  Card,
  Notice,
  PageHeader,
  inputClass,
} from "@/components/ui";
import { apiGet, apiSend } from "@/lib/client/api";
import { ERRAND_STATUS, PAYMENT_STATUS } from "@/lib/errands/status";
import { RUNNERS } from "@/lib/errands/runners";
import { getForm } from "@/lib/forms/catalog";
import { getServices } from "@/lib/kb";
import type {
  DocumentRecord,
  ErrandTask,
  FormSession,
  Payment,
} from "@/types/app";

interface HydratedTask extends ErrandTask {
  payment: Payment | null;
}

export default function ErrandsPage() {
  const { t, lang } = useLang();
  const [tasks, setTasks] = useState<HydratedTask[]>([]);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [forms, setForms] = useState<FormSession[]>([]);
  const [serviceId, setServiceId] = useState("");
  const [title, setTitle] = useState("");
  const [office, setOffice] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("250");
  const [phone, setPhone] = useState("");
  const [selectedDocs, setSelectedDocs] = useState<string[]>([]);
  const [selectedForms, setSelectedForms] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checkout, setCheckout] = useState<Payment | null>(null);

  async function refresh() {
    const result = await apiGet<{ tasks: HydratedTask[] }>("/api/errands");
    setTasks(result.tasks);
  }

  useEffect(() => {
    refresh().catch((cause) => setError((cause as Error).message));
    apiGet<{ documents: DocumentRecord[] }>("/api/reader")
      .then((result) => setDocuments(result.documents))
      .catch(() => undefined);
    apiGet<{ sessions: FormSession[] }>("/api/forms")
      .then((result) =>
        setForms(result.sessions.filter((session) => session.status === "paid"))
      )
      .catch(() => undefined);
  }, []);

  function toggle(list: string[], value: string): string[] {
    return list.includes(value)
      ? list.filter((item) => item !== value)
      : [...list, value];
  }

  async function createTask() {
    setBusy(true);
    setError(null);
    try {
      const created = await apiSend<{ task: ErrandTask }>(
        "/api/errands",
        "POST",
        {
          title,
          description,
          kebeleOffice: office,
          serviceId: serviceId || undefined,
          priceEtb: Number(price),
          contactPhone: phone,
          documentIds: selectedDocs,
          formSessionIds: selectedForms,
        }
      );

      // Escrow is funded straight away: a runner cannot see the task until the
      // money is actually held.
      const initiated = await apiSend<{ payment: Payment }>(
        "/api/payments",
        "POST",
        {
          action: "initiate",
          purpose: "errand_escrow",
          referenceId: created.task.id,
        }
      );

      setCheckout(initiated.payment);
      setTitle("");
      setDescription("");
      setOffice("");
      setSelectedDocs([]);
      setSelectedForms([]);
      await refresh();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function confirmEscrow() {
    if (!checkout) return;
    setBusy(true);
    try {
      await apiSend<{ payment: Payment }>("/api/payments", "POST", {
        action: "confirm",
        paymentId: checkout.id,
      });
      setCheckout(null);
      await refresh();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={t("አስፈጻሚ መቅጠር", "Hire a runner")}
        subtitle={t(
          "ወደ ቀበሌ የሚሄድ የተረጋገጠ ሰው ይቅጠሩ። ክፍያው እርስዎ እስኪያረጋግጡ ድረስ ተይዞ ይቆያል።",
          "Send a vetted runner in your place. The payment is held until you confirm the job is done."
        )}
        badge={<Badge tone="gold">{t("የሚከፈልበት", "Paid")}</Badge>}
      />

      <Notice>
        {t(
          `የአስፈጻሚዎች ቁጥር ${RUNNERS.length} ነው፤ ሁሉም በእጅ የተረጋገጡ ናቸው። ማንኛውም ሰው በራሱ መመዝገብ አይችልም።`,
          `${RUNNERS.length} runners, each vetted by hand. There is no open signup — this involves other people's documents.`
        )}{" "}
        <Link href="/runner" className="text-brand underline">
          {t("የአስፈጻሚ ገጽ ክፈት", "Open runner dashboard")}
        </Link>
      </Notice>

      {error ? <Notice tone="danger">{error}</Notice> : null}

      {tasks.length > 0 ? (
        <Card>
          <p className="text-[11px] uppercase tracking-wider text-muted">
            {t("የእኔ ተግባራት", "My tasks")}
          </p>
          <ul className="mt-2 divide-y divide-line">
            {tasks.map((task) => {
              const status = ERRAND_STATUS[task.status];
              const paymentStatus = task.payment
                ? PAYMENT_STATUS[task.payment.status]
                : null;
              return (
                <li key={task.id}>
                  <Link href={`/errands/${task.id}`} className="block py-3">
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-sm">{task.title}</span>
                      <Badge tone={status.tone}>
                        {lang === "am" ? status.am : status.en}
                      </Badge>
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-[11px] text-muted">
                      <span>{task.kebeleOffice}</span>
                      <span>·</span>
                      <span>{task.priceEtb} ETB</span>
                      {paymentStatus ? (
                        <>
                          <span>·</span>
                          <span>
                            {lang === "am" ? paymentStatus.am : paymentStatus.en}
                          </span>
                        </>
                      ) : null}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      ) : null}

      <Card>
        <p className="text-[11px] uppercase tracking-wider text-muted">
          {t("አዲስ ተግባር", "New task")}
        </p>

        <div className="mt-3 space-y-3">
          <div>
            <label className="text-xs text-muted" htmlFor="service">
              {t("የሚያስፈልገው አገልግሎት", "Service needed")}
            </label>
            <select
              id="service"
              value={serviceId}
              onChange={(event) => {
                setServiceId(event.target.value);
                const service = getServices().find(
                  (item) => item.id === event.target.value
                );
                if (service) {
                  setTitle(lang === "am" ? service.service_am : service.service_en);
                }
              }}
              className={inputClass("mt-1")}
            >
              <option value="">{t("ይምረጡ...", "Select...")}</option>
              {getServices().map((service) => (
                <option key={service.id} value={service.id}>
                  {lang === "am" ? service.service_am : service.service_en}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs text-muted" htmlFor="title">
              {t("የተግባሩ ስም", "Task title")}
            </label>
            <input
              id="title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              className={inputClass("mt-1")}
            />
          </div>

          <div>
            <label className="text-xs text-muted" htmlFor="office">
              {t("የቀበሌ ጽ/ቤት", "Kebele office")}
            </label>
            <input
              id="office"
              value={office}
              onChange={(event) => setOffice(event.target.value)}
              placeholder={t("ቦሌ ወረዳ 03 ቀበሌ 08", "Bole Woreda 03 Kebele 08")}
              className={inputClass("mt-1")}
            />
          </div>

          <div>
            <label className="text-xs text-muted" htmlFor="description">
              {t("ዝርዝር መመሪያ", "Instructions")}
            </label>
            <textarea
              id="description"
              rows={3}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder={t(
                "ምን እንዲደረግ ይፈልጋሉ? መቼ? ማንን መጠየቅ?",
                "What should be done, when, and who should they ask for?"
              )}
              className={inputClass("mt-1 resize-none")}
            />
          </div>

          <div className="flex gap-3">
            <div className="flex-1">
              <label className="text-xs text-muted" htmlFor="price">
                {t("ክፍያ (ETB)", "Price (ETB)")}
              </label>
              <input
                id="price"
                type="number"
                min={50}
                max={5000}
                value={price}
                onChange={(event) => setPrice(event.target.value)}
                className={inputClass("mt-1")}
              />
            </div>
            <div className="flex-1">
              <label className="text-xs text-muted" htmlFor="phone">
                {t("ስልክ", "Phone")}
              </label>
              <input
                id="phone"
                type="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder="09xxxxxxxx"
                className={inputClass("mt-1")}
              />
            </div>
          </div>

          {documents.length > 0 ? (
            <div>
              <p className="text-xs text-muted">
                {t("የሚያያዙ ሰነዶች", "Attach documents")}
              </p>
              <div className="mt-1 space-y-1">
                {documents.map((document) => (
                  <label
                    key={document.id}
                    className="flex items-center gap-2 text-sm"
                  >
                    <input
                      type="checkbox"
                      checked={selectedDocs.includes(document.id)}
                      onChange={() =>
                        setSelectedDocs((prev) => toggle(prev, document.id))
                      }
                      className="size-4 accent-[var(--color-brand)]"
                    />
                    {lang === "am"
                      ? document.docTypeLabelAm
                      : document.docTypeLabelEn}
                  </label>
                ))}
              </div>
            </div>
          ) : null}

          {forms.length > 0 ? (
            <div>
              <p className="text-xs text-muted">
                {t("የተከፈለባቸው ቅጾች", "Attach completed forms")}
              </p>
              <div className="mt-1 space-y-1">
                {forms.map((session) => {
                  const form = getForm(session.formId);
                  return (
                    <label
                      key={session.id}
                      className="flex items-center gap-2 text-sm"
                    >
                      <input
                        type="checkbox"
                        checked={selectedForms.includes(session.id)}
                        onChange={() =>
                          setSelectedForms((prev) => toggle(prev, session.id))
                        }
                        className="size-4 accent-[var(--color-brand)]"
                      />
                      {form
                        ? lang === "am"
                          ? form.title_am
                          : form.title_en
                        : session.formId}
                    </label>
                  );
                })}
              </div>
            </div>
          ) : null}

          <Button
            className="w-full"
            onClick={createTask}
            disabled={busy || !title.trim() || !office.trim() || !phone.trim()}
          >
            {busy
              ? t("እየተላከ...", "Posting...")
              : t("ተግባር ለጥፍ እና ክፍያ ያዝ", "Post task and hold payment")}
          </Button>
        </div>
      </Card>

      {checkout ? (
        <div className="fixed inset-0 z-20 flex items-end bg-ink/80 p-4 backdrop-blur">
          <Card className="w-full">
            <div className="flex items-center justify-between">
              <span className="text-base font-medium">telebirr</span>
              <Badge tone={checkout.mocked ? "gold" : "brand"}>
                {checkout.mocked ? t("የሙከራ ክፍያ", "Mock payment") : "live"}
              </Badge>
            </div>
            <p className="mt-3 text-2xl font-semibold">{checkout.amountEtb} ETB</p>
            <Notice tone="gold">
              {t(
                "ገንዘቡ ተይዞ ይቆያል። ተግባሩ መጠናቀቁን እርስዎ ሲያረጋግጡ ብቻ ለአስፈጻሚው ይለቀቃል።",
                "The money is held, and only released to the runner when you confirm the job is done."
              )}
            </Notice>
            <div className="mt-4 flex gap-2">
              <Button variant="ghost" onClick={() => setCheckout(null)}>
                {t("በኋላ", "Later")}
              </Button>
              <Button className="flex-1" onClick={confirmEscrow} disabled={busy}>
                {t("ክፍያ አረጋግጥ", "Confirm payment")}
              </Button>
            </div>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
