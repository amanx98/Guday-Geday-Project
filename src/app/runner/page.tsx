"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLang } from "@/components/language-provider";
import {
  Badge,
  Button,
  Card,
  Notice,
  PageHeader,
  inputClass,
} from "@/components/ui";
import { apiGet, apiSend, apiUpload } from "@/lib/client/api";
import { RUNNERS } from "@/lib/errands/runners";
import { ERRAND_STATUS, PAYMENT_STATUS } from "@/lib/errands/status";
import type { ErrandTask, Payment, SmsLogEntry } from "@/types/app";

interface RunnerTask extends ErrandTask {
  payment: Payment | null;
}

const RUNNER_KEY = "kn_runner_id";

export default function RunnerPage() {
  const { t, lang } = useLang();
  const [runnerId, setRunnerId] = useState<string>(RUNNERS[0].id);
  const [tasks, setTasks] = useState<RunnerTask[]>([]);
  const [messages, setMessages] = useState<SmsLogEntry[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const proofInputs = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    const stored = window.localStorage.getItem(RUNNER_KEY);
    if (stored && RUNNERS.some((runner) => runner.id === stored)) {
      setRunnerId(stored);
    }
  }, []);

  const load = useCallback(async () => {
    const result = await apiGet<{ tasks: RunnerTask[] }>(
      `/api/errands?scope=runner&runnerId=${runnerId}`
    );
    setTasks(result.tasks);
    const outbox = await apiGet<{ messages: SmsLogEntry[] }>("/api/notifications");
    setMessages(outbox.messages);
  }, [runnerId]);

  useEffect(() => {
    load().catch((cause) => setError((cause as Error).message));
  }, [load]);

  function chooseRunner(id: string) {
    setRunnerId(id);
    window.localStorage.setItem(RUNNER_KEY, id);
  }

  async function act(taskId: string, action: "accept" | "start") {
    setBusy(taskId);
    setError(null);
    try {
      await apiSend(`/api/errands/${taskId}`, "PATCH", {
        action,
        runnerId,
        note: notes[taskId] ?? "",
      });
      await load();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function complete(taskId: string) {
    setBusy(taskId);
    setError(null);
    try {
      const form = new FormData();
      form.append("action", "complete");
      form.append("runnerId", runnerId);
      form.append("note", notes[taskId] ?? "");
      const file = proofInputs.current[taskId]?.files?.[0];
      if (file) form.append("proof", file);
      await apiUpload(`/api/errands/${taskId}`, "PATCH", form);
      await load();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={t("የአስፈጻሚ ገጽ", "Runner dashboard")}
        subtitle={t(
          "የተረጋገጡ አስፈጻሚዎች ብቻ የሚጠቀሙበት ገጽ። ክፍያው በተያዘባቸው ተግባራት ብቻ ይታያሉ።",
          "For vetted runners only. Tasks appear here once their payment is held in escrow."
        )}
      />

      <Card>
        <label className="text-xs text-muted" htmlFor="runner">
          {t("እኔ ማን ነኝ", "I am")}
        </label>
        <select
          id="runner"
          value={runnerId}
          onChange={(event) => chooseRunner(event.target.value)}
          className={inputClass("mt-1")}
        >
          {RUNNERS.map((runner) => (
            <option key={runner.id} value={runner.id}>
              {runner.name} — {runner.zones.join(", ")}
            </option>
          ))}
        </select>
      </Card>

      {error ? <Notice tone="danger">{error}</Notice> : null}

      {tasks.length === 0 ? (
        <Notice>
          {t(
            "አሁን የሚሰራ ተግባር የለም። ተጠቃሚ ተግባር ለጥፎ ክፍያውን ሲያረጋግጥ በዚህ ገጽ ላይ ይታያል።",
            "No work right now. Tasks show up once a user posts one and funds the escrow."
          )}
        </Notice>
      ) : null}

      <div className="space-y-3">
        {tasks.map((task) => {
          const status = ERRAND_STATUS[task.status];
          const mine = task.runnerId === runnerId;
          return (
            <Card key={task.id}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-medium">{task.title}</h2>
                  <p className="mt-0.5 text-xs text-muted">{task.kebeleOffice}</p>
                </div>
                <Badge tone={status.tone}>
                  {lang === "am" ? status.am : status.en}
                </Badge>
              </div>

              <div className="mt-2 flex items-center gap-2 text-xs text-muted">
                <span>{task.priceEtb} ETB</span>
                {task.payment ? (
                  <>
                    <span>·</span>
                    <span>
                      {lang === "am"
                        ? PAYMENT_STATUS[task.payment.status].am
                        : PAYMENT_STATUS[task.payment.status].en}
                    </span>
                  </>
                ) : null}
                <span>·</span>
                <a href={`tel:${task.contactPhone}`} className="text-brand">
                  {task.contactPhone}
                </a>
              </div>

              {task.description ? (
                <p className="mt-2 whitespace-pre-line text-sm">
                  {task.description}
                </p>
              ) : null}

              {task.documentIds.length > 0 ? (
                <p className="mt-2 text-xs text-muted">
                  {task.documentIds.length}{" "}
                  {t("የተያዙ ሰነዶች", "attached documents")}
                </p>
              ) : null}

              {task.status === "in_progress" && mine ? (
                <div className="mt-3 space-y-2">
                  <input
                    ref={(element) => {
                      proofInputs.current[task.id] = element;
                    }}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="block w-full text-xs text-muted"
                  />
                  <textarea
                    rows={2}
                    value={notes[task.id] ?? ""}
                    onChange={(event) =>
                      setNotes({ ...notes, [task.id]: event.target.value })
                    }
                    placeholder={t(
                      "ምን ተደረገ? ቀጥሎ መቼ መምጣት አለበት?",
                      "What was done? When should they come back?"
                    )}
                    className={inputClass("resize-none")}
                  />
                </div>
              ) : null}

              <div className="mt-3 flex gap-2">
                {task.status === "open" ? (
                  <Button
                    className="flex-1"
                    onClick={() => act(task.id, "accept")}
                    disabled={busy === task.id}
                  >
                    {t("ተቀበል", "Accept")}
                  </Button>
                ) : null}

                {task.status === "accepted" && mine ? (
                  <Button
                    className="flex-1"
                    onClick={() => act(task.id, "start")}
                    disabled={busy === task.id}
                  >
                    {t("ጀምር", "Start")}
                  </Button>
                ) : null}

                {task.status === "in_progress" && mine ? (
                  <Button
                    className="flex-1"
                    onClick={() => complete(task.id)}
                    disabled={busy === task.id}
                  >
                    {t("ተጠናቋል ብለህ ላክ", "Mark as done")}
                  </Button>
                ) : null}

                {task.status === "awaiting_confirmation" ? (
                  <p className="text-xs text-muted">
                    {t(
                      "የተጠቃሚ ማረጋገጫ ይጠበቃል። ከዚያ ክፍያው ይለቀቃል።",
                      "Waiting for the user to confirm, then the payment is released."
                    )}
                  </p>
                ) : null}

                {task.status === "completed" ? (
                  <p className="text-xs text-brand">
                    {t("ክፍያው ተለቋል።", "Payment released.")}
                  </p>
                ) : null}
              </div>
            </Card>
          );
        })}
      </div>

      {messages.length > 0 ? (
        <Card>
          <p className="text-[11px] uppercase tracking-wider text-muted">
            {t("የSMS መዝገብ", "SMS outbox")}
          </p>
          <ul className="mt-2 space-y-2 text-xs">
            {messages.map((message) => (
              <li key={message.id} className="border-b border-line pb-2">
                <div className="flex items-center justify-between gap-2 text-muted">
                  <span>{message.to}</span>
                  <span>{message.mocked ? t("ሙከራ", "mock") : "sent"}</span>
                </div>
                <p className="mt-0.5">{message.message}</p>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}
