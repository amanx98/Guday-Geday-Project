"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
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
import { getForm, missingRequiredFields } from "@/lib/forms/catalog";
import type { FormSession, Payment } from "@/types/app";

export default function FormFillPage() {
  const { t, lang } = useLang();
  const params = useParams<{ sessionId: string }>();
  const sessionId = params.sessionId;

  const [session, setSession] = useState<FormSession | null>(null);
  const [payment, setPayment] = useState<Payment | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [step, setStep] = useState(0);
  const [reviewing, setReviewing] = useState(false);
  const [help, setHelp] = useState<string | null>(null);
  const [loadingHelp, setLoadingHelp] = useState(false);
  const [dictating, setDictating] = useState(false);
  const [checkout, setCheckout] = useState<{ checkoutUrl: string | null } | null>(
    null
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const prefilledKeys = useRef<Set<string>>(new Set());
  const form = session ? getForm(session.formId) : undefined;

  useEffect(() => {
    apiGet<{ session: FormSession; payment: Payment | null }>(
      `/api/forms/${sessionId}`
    )
      .then((result) => {
        setSession(result.session);
        setPayment(result.payment);
        setValues(result.session.values);
        prefilledKeys.current = new Set(Object.keys(result.session.values));
        if (result.session.status !== "draft") setReviewing(true);
      })
      .catch((cause) => setError((cause as Error).message));
  }, [sessionId]);

  const field = form && !reviewing ? form.fields[step] : undefined;
  const missing = useMemo(
    () => (form ? missingRequiredFields(form, values) : []),
    [form, values]
  );

  useEffect(() => {
    setHelp(null);
  }, [step]);

  async function persist(next: Record<string, string>) {
    setValues(next);
    try {
      await apiSend<{ session: FormSession }>(
        `/api/forms/${sessionId}`,
        "PATCH",
        { values: next }
      );
    } catch (cause) {
      setError((cause as Error).message);
    }
  }

  async function explainField() {
    if (!form || !field) return;
    setLoadingHelp(true);
    try {
      const result = await apiSend<{ help: string }>(
        "/api/forms/field-help",
        "POST",
        { formId: form.id, fieldKey: field.key, lang }
      );
      setHelp(result.help);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setLoadingHelp(false);
    }
  }

  async function dictateField() {
    if (!field) return;
    setDictating(true);
    setError(null);
    try {
      let blob = new Blob([new Uint8Array([0])], { type: "audio/webm" });
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const recorder = new MediaRecorder(stream);
        const chunks: Blob[] = [];
        recorder.ondataavailable = (event) => {
          if (event.data.size > 0) chunks.push(event.data);
        };
        const recorded = new Promise<Blob>((resolve) => {
          recorder.onstop = () => {
            stream.getTracks().forEach((track) => track.stop());
            resolve(new Blob(chunks, { type: recorder.mimeType || "audio/webm" }));
          };
        });
        recorder.start();
        // Short fixed window keeps single-field dictation simple: speak the value,
        // and it submits itself.
        await new Promise((resolve) => setTimeout(resolve, 3500));
        recorder.stop();
        blob = await recorded;
      } catch {
        // No microphone: fall through with the empty clip so mock STT still answers.
      }

      const formData = new FormData();
      formData.append("audio", blob, "field.webm");
      formData.append("lang", lang);
      formData.append("hint", field.key);
      const result = await apiUpload<{ text: string }>("/api/stt", "POST", formData);
      await persist({ ...values, [field.key]: result.text });
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setDictating(false);
    }
  }

  async function startPayment() {
    if (!session) return;
    setBusy(true);
    setError(null);
    try {
      const result = await apiSend<{
        payment: Payment;
        checkoutUrl: string | null;
      }>("/api/payments", "POST", {
        action: "initiate",
        purpose: "form_pdf",
        referenceId: session.id,
      });
      setPayment(result.payment);
      setCheckout({ checkoutUrl: result.checkoutUrl });
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function confirmPayment() {
    if (!payment) return;
    setBusy(true);
    try {
      const result = await apiSend<{ payment: Payment }>(
        "/api/payments",
        "POST",
        { action: "confirm", paymentId: payment.id }
      );
      setPayment(result.payment);
      setCheckout(null);
      setSession((prev) => (prev ? { ...prev, status: "paid" } : prev));
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (error && !session) return <Notice tone="danger">{error}</Notice>;
  if (!session || !form) return <Spinner label={t("እየተጫነ...", "Loading...")} />;

  const isPaid = session.status === "paid";
  const progress = reviewing
    ? 100
    : Math.round((step / form.fields.length) * 100);

  return (
    <div className="space-y-4">
      <PageHeader
        title={lang === "am" ? form.title_am : form.title_en}
        subtitle={
          reviewing
            ? t("መረጃውን ያረጋግጡ", "Check your answers")
            : t(
                `ጥያቄ ${step + 1} ከ ${form.fields.length}`,
                `Question ${step + 1} of ${form.fields.length}`
              )
        }
        badge={
          isPaid ? (
            <Badge tone="brand">{t("ተከፍሏል", "Paid")}</Badge>
          ) : (
            <Badge tone="gold">{form.priceEtb} ETB</Badge>
          )
        }
      />

      <div className="h-1 w-full overflow-hidden rounded-full bg-surface-2">
        <div
          className="h-full rounded-full bg-brand transition-all"
          style={{ width: `${progress}%` }}
        />
      </div>

      {error ? <Notice tone="danger">{error}</Notice> : null}

      {!reviewing && missing.length > 0 ? (
        <Notice tone="gold">
          {t(
            "ከሰነዱ የተወሰደው መረጃ ያልተሟላ ነው። ቅጹን መሙላት ይቀጥሉ — ባዶ የቀሩትን ቦታዎች በኋላ ይሙሉ።",
            "Details from your document are incomplete. Keep filling the form — complete any empty fields later."
          )}
        </Notice>
      ) : null}

      {field ? (
        <Card>
          <label className="block text-base font-medium" htmlFor={field.key}>
            {lang === "am" ? field.label_am : field.label_en}
            {field.required ? <span className="text-danger"> *</span> : null}
          </label>

          <p className="mt-1 text-sm text-muted">
            {help ?? (lang === "am" ? field.help_am : field.help_en)}
          </p>

          {prefilledKeys.current.has(field.key) && values[field.key] ? (
            <div className="mt-2">
              <Badge tone="brand">
                {t("ከሰነድዎ የተወሰደ", "From your document")}
              </Badge>
            </div>
          ) : null}

          <div className="mt-3">
            {field.type === "select" ? (
              <select
                id={field.key}
                value={values[field.key] ?? ""}
                onChange={(event) =>
                  persist({ ...values, [field.key]: event.target.value })
                }
                className={inputClass()}
              >
                <option value="">{t("ይምረጡ...", "Select...")}</option>
                {field.options?.map((option) => (
                  <option key={option.value} value={option.value}>
                    {lang === "am" ? option.label_am : option.label_en}
                  </option>
                ))}
              </select>
            ) : field.type === "textarea" ? (
              <textarea
                id={field.key}
                rows={4}
                value={values[field.key] ?? ""}
                placeholder={field.placeholder}
                onChange={(event) =>
                  setValues({ ...values, [field.key]: event.target.value })
                }
                onBlur={() => persist(values)}
                className={inputClass("resize-none")}
              />
            ) : (
              <input
                id={field.key}
                type={field.type === "tel" ? "tel" : "text"}
                value={values[field.key] ?? ""}
                placeholder={field.placeholder}
                onChange={(event) =>
                  setValues({ ...values, [field.key]: event.target.value })
                }
                onBlur={() => persist(values)}
                className={inputClass()}
              />
            )}
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="secondary" onClick={explainField} disabled={loadingHelp}>
              {loadingHelp
                ? t("እየጠየቅሁ...", "Asking...")
                : t("ይህ ምን ማለት ነው?", "What does this mean?")}
            </Button>
            <Button variant="secondary" onClick={dictateField} disabled={dictating}>
              {dictating ? t("እየሰማሁ...", "Listening...") : t("በድምጽ ሙላ", "Dictate")}
            </Button>
          </div>

          <div className="mt-4 flex gap-2">
            <Button
              variant="ghost"
              onClick={() => setStep((prev) => Math.max(0, prev - 1))}
              disabled={step === 0}
            >
              {t("ተመለስ", "Back")}
            </Button>
            <Button
              className="flex-1"
              onClick={() => {
                void persist(values);
                if (step + 1 >= form.fields.length) setReviewing(true);
                else setStep(step + 1);
              }}
            >
              {step + 1 >= form.fields.length
                ? t("ወደ ማረጋገጫ", "Review")
                : t("ቀጥል", "Next")}
            </Button>
          </div>
          {field.required && !(values[field.key] ?? "").trim() ? (
            <p className="mt-2 text-center text-xs text-gold">
              {t(
                "ይህ ቦታ ባዶ ነው — ቀጥለው በኋላ መመለስ ይችላሉ።",
                "This field is empty — you can continue and fill it later."
              )}
            </p>
          ) : null}
        </Card>
      ) : null}

      {reviewing ? (
        <>
          <Card>
            <dl className="divide-y divide-line text-sm">
              {form.fields.map((item) => (
                <div key={item.key} className="flex gap-3 py-2">
                  <dt className="w-36 shrink-0 text-muted">
                    {lang === "am" ? item.label_am : item.label_en}
                  </dt>
                  <dd className="flex-1 whitespace-pre-line">
                    {values[item.key] || (
                      <span className="text-danger">
                        {t("ባዶ", "empty")}
                      </span>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
            <Button
              variant="secondary"
              className="mt-3 w-full"
              onClick={() => {
                setReviewing(false);
                setStep(0);
              }}
            >
              {t("መልሶ አስተካክል", "Edit answers")}
            </Button>
          </Card>

          {missing.length > 0 ? (
            <Notice tone="gold">
              {t(
                "አንዳንድ አስፈላጊ ቦታዎች አሁንም ባዶ ናቸው። አሁን መክፈል እና ማተም ይችላሉ፤ ነገር ግን ወደ ቀበሌ ከመሄድዎ በፊት እነዚህን ሁሉ ይሙሉ፦ ",
                "Some required fields are still empty. You can pay and print now, but fill all of these before you go to the kebele: "
              )}
              {missing
                .map((item) => (lang === "am" ? item.label_am : item.label_en))
                .join(", ")}
            </Notice>
          ) : null}

          {isPaid ? (
            <Card>
              <p className="text-sm">
                {t(
                  "ክፍያው ተጠናቋል። ቅጹን አትመው ወደ ቀበሌ ይዘው ይሂዱ።",
                  "Payment complete. Print the form and take it to the kebele."
                )}
              </p>
              {missing.length > 0 ? (
                <Notice tone="danger">
                  {t(
                    "ባዶ ቦታዎች አሉ። ወደ ቀበሌ ከመውሰድዎ በፊት መልሰው አስተካክለው ሙሉ።",
                    "Empty fields remain. Edit and complete them before taking this to the kebele."
                  )}
                </Notice>
              ) : null}
              <Link href={`/forms/${session.id}/print`} className="mt-3 block">
                <Button className="w-full">
                  {t("ቅጹን ክፈት እና አትም", "Open and print the form")}
                </Button>
              </Link>
              <Link href="/errands" className="mt-2 block">
                <Button variant="secondary" className="w-full">
                  {t(
                    "መሄድ አልችልም — አስፈጻሚ ቅጠር",
                    "I can't go — hire a runner"
                  )}
                </Button>
              </Link>
            </Card>
          ) : (
            <Card>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted">
                  {t("የቅጽ ዝግጅት ክፍያ", "Form preparation fee")}
                </span>
                <span className="text-base font-medium">{form.priceEtb} ETB</span>
              </div>
              <Button
                className="mt-3 w-full"
                onClick={startPayment}
                disabled={busy}
              >
                {busy
                  ? t("እየተከፈተ...", "Opening...")
                  : t("በቴሌብር ክፈል", "Pay with Telebirr")}
              </Button>
              {missing.length > 0 ? (
                <p className="mt-2 text-center text-xs text-gold">
                  {t(
                    "ክፍያው ቢፈቀድም፣ ባዶ ቦታዎቹን በኋላ መሙላት አይርሱ።",
                    "Payment is allowed, but remember to fill the empty fields later."
                  )}
                </p>
              ) : null}
            </Card>
          )}
        </>
      ) : null}

      {checkout && payment && payment.status === "pending" ? (
        <div className="fixed inset-0 z-20 flex items-end bg-ink/80 p-4 backdrop-blur">
          <Card className="w-full">
            <div className="flex items-center justify-between">
              <span className="text-base font-medium">telebirr</span>
              <Badge tone={payment.mocked ? "gold" : "brand"}>
                {payment.mocked ? t("የሙከራ ክፍያ", "Mock payment") : "live"}
              </Badge>
            </div>
            <p className="mt-3 text-2xl font-semibold">{payment.amountEtb} ETB</p>
            <p className="mt-1 text-xs text-muted">
              {t("የክፍያ ማጣቀሻ", "Reference")}: {payment.providerRef}
            </p>

            {payment.mocked ? (
              <Notice tone="gold">
                {t(
                  "ይህ የሙከራ ክፍያ ነው፤ ገንዘብ አይተላለፍም። የክፍያው ደረጃዎች ግን እንደ ትክክለኛው ይሰራሉ።",
                  "This is a mock charge — no money moves, but the payment states behave exactly like the real thing."
                )}
              </Notice>
            ) : checkout.checkoutUrl ? (
              <a
                href={checkout.checkoutUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-2 block text-sm text-brand underline"
              >
                {t("ወደ ቴሌብር ገጽ ሂድ", "Open Telebirr checkout")}
              </a>
            ) : null}

            <div className="mt-4 flex gap-2">
              <Button variant="ghost" onClick={() => setCheckout(null)}>
                {t("ሰርዝ", "Cancel")}
              </Button>
              <Button className="flex-1" onClick={confirmPayment} disabled={busy}>
                {busy ? t("እየተረጋገጠ...", "Confirming...") : t("ክፍያ አረጋግጥ", "Confirm payment")}
              </Button>
            </div>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
