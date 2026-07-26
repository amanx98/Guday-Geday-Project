"use client";

import { useRef, useState } from "react";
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
import { apiSend, apiUpload } from "@/lib/client/api";
import { getServiceById } from "@/lib/kb";
import type { AssistantSource } from "@/types/app";

interface AssistantResponse {
  answer: string;
  sources: AssistantSource[];
  grounded: boolean;
  provider: string;
  warning?: string;
}

interface Turn {
  id: string;
  question: string;
  answer?: string;
  sources: AssistantSource[];
  grounded?: boolean;
  provider?: string;
  warning?: string;
  error?: string;
  loading: boolean;
}

const SUGGESTED_SERVICE_IDS = [
  "svc_id_replacement_lost",
  "svc_residence_certificate",
  "svc_id_renewal",
  "svc_birth_registration",
  "svc_change_of_address",
];

export default function AssistantPage() {
  const { t, lang } = useLang();
  const [input, setInput] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [micNote, setMicNote] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  async function speak(text: string) {
    try {
      const result = await apiSend<{
        mode: "browser" | "audio";
        text?: string;
        audioBase64?: string;
        mimeType?: string;
      }>("/api/tts", "POST", { text, lang });

      if (result.mode === "audio" && result.audioBase64) {
        const audio = new Audio(
          `data:${result.mimeType ?? "audio/mpeg"};base64,${result.audioBase64}`
        );
        await audio.play();
        return;
      }

      // Fallback: browser speech. Prefer an Amharic system voice when present.
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(result.text ?? text);
      const wanted = lang === "am" ? "am" : "en";
      const voices = window.speechSynthesis.getVoices();
      const match =
        voices.find((voice) => voice.lang.toLowerCase().startsWith(`${wanted}-et`)) ||
        voices.find((voice) => voice.lang.toLowerCase().startsWith(wanted)) ||
        voices.find((voice) => /amharic|ethiopic/i.test(voice.name));
      if (match) utterance.voice = match;
      utterance.lang = match?.lang || (lang === "am" ? "am-ET" : "en-US");
      utterance.rate = 0.95;
      window.speechSynthesis.speak(utterance);
    } catch {
      setMicNote(t("ድምጽ ማጫወት አልተቻለም።", "Could not play the audio."));
    }
  }

  async function askQuestion(question: string, readAloud = false) {
    const trimmed = question.trim();
    if (!trimmed) return;

    const id = `turn_${Date.now()}`;
    setTurns((prev) => [
      ...prev,
      { id, question: trimmed, sources: [], loading: true },
    ]);
    setInput("");

    try {
      const result = await apiSend<AssistantResponse>(
        "/api/assistant",
        "POST",
        { question: trimmed, lang }
      );
      setTurns((prev) =>
        prev.map((turn) =>
          turn.id === id ? { ...turn, ...result, loading: false } : turn
        )
      );
      if (readAloud) await speak(result.answer);
    } catch (error) {
      setTurns((prev) =>
        prev.map((turn) =>
          turn.id === id
            ? { ...turn, loading: false, error: (error as Error).message }
            : turn
        )
      );
    }
  }

  async function transcribeAndAsk(blob: Blob) {
    setTranscribing(true);
    try {
      const form = new FormData();
      form.append("audio", blob, "question.webm");
      form.append("lang", lang);
      const result = await apiUpload<{ text: string; mocked: boolean }>(
        "/api/stt",
        "POST",
        form
      );
      await askQuestion(result.text, true);
    } catch (error) {
      setMicNote((error as Error).message);
    } finally {
      setTranscribing(false);
    }
  }

  async function startRecording() {
    setMicNote(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        await transcribeAndAsk(
          new Blob(chunksRef.current, {
            type: recorder.mimeType || "audio/webm",
          })
        );
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      // No mic (or permission denied) must not block the flow: mock transcription
      // does not need real audio, so we send an empty clip and carry on.
      setMicNote(
        t(
          "ማይክሮፎን አልተገኘም። በምትኩ የናሙና ጥያቄ ተጠቅሜያለሁ።",
          "No microphone available, so a sample question was used instead."
        )
      );
      await transcribeAndAsk(new Blob([new Uint8Array([0])], { type: "audio/webm" }));
    }
  }

  function stopRecording() {
    recorderRef.current?.stop();
    recorderRef.current = null;
    setRecording(false);
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={t("የድምጽ አማካሪ", "Voice assistant")}
        subtitle={t(
          "በአማርኛ ይጠይቁ። መልሱ ከተረጋገጠ የቀበሌ አሰራር መረጃ ብቻ ይመጣል፤ ግምት አይሰጥም።",
          "Ask in Amharic. Answers come only from verified kebele procedure text — never a guess."
        )}
      />

      {turns.length === 0 ? (
        <Card>
          <p className="text-sm text-muted">
            {t("በተለምዶ የሚጠየቁ፦", "Commonly asked:")}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {SUGGESTED_SERVICE_IDS.map((id) => {
              const service = getServiceById(id);
              if (!service) return null;
              const label =
                lang === "am"
                  ? service.aliases_am[0] ?? service.service_am
                  : service.aliases_en[0] ?? service.service_en;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => askQuestion(label)}
                  className="rounded-full border border-line bg-surface-2 px-3 py-2 text-xs text-fg hover:border-brand"
                >
                  {label}
                </button>
              );
            })}
          </div>
        </Card>
      ) : null}

      <div className="space-y-3">
        {turns.map((turn) => (
          <div key={turn.id} className="space-y-2">
            <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-brand-soft px-4 py-2 text-sm text-brand">
              {turn.question}
            </div>

            <Card className="max-w-[95%]">
              {turn.loading ? (
                <Spinner label={t("እየፈለግኩ ነው...", "Looking it up...")} />
              ) : turn.error ? (
                <Notice tone="danger">{turn.error}</Notice>
              ) : (
                <>
                  {turn.grounded === false ? (
                    <div className="mb-2">
                      <Badge tone="gold">
                        {t("መረጃ አልተገኘም", "No verified match")}
                      </Badge>
                    </div>
                  ) : null}

                  <p className="whitespace-pre-line text-sm">{turn.answer}</p>

                  {turn.sources.length > 0 ? (
                    <div className="mt-3 border-t border-line pt-3">
                      <p className="text-[11px] uppercase tracking-wider text-muted">
                        {t("የመረጃ ምንጭ", "Sources")}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {turn.sources.map((source) => (
                          <Badge key={source.id} tone="neutral">
                            {lang === "am" ? source.labelAm : source.labelEn}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  <div className="mt-3 flex items-center gap-2">
                    <Button
                      variant="secondary"
                      onClick={() => turn.answer && speak(turn.answer)}
                    >
                      {t("ድምጽ አጫውት", "Listen")}
                    </Button>
                    {turn.provider?.startsWith("mock") ||
                    turn.provider === "kb-grounded" ||
                    turn.provider === "kb-guard" ? (
                      <span className="text-[11px] text-muted">
                        {t("ከእውቀት መሠረት", "from knowledge base")}
                      </span>
                    ) : null}
                  </div>

                  {turn.warning ? (
                    <div className="mt-2">
                      <Notice tone="gold">{turn.warning}</Notice>
                    </div>
                  ) : null}
                </>
              )}
            </Card>
          </div>
        ))}
      </div>

      {micNote ? <Notice tone="gold">{micNote}</Notice> : null}

      <div className="sticky bottom-20 space-y-2 rounded-2xl border border-line bg-surface/95 p-3 backdrop-blur">
        <textarea
          value={input}
          onChange={(event) => setInput(event.target.value)}
          rows={2}
          placeholder={t(
            "ጥያቄዎን ይጻፉ ወይም ማይክሮፎኑን ይጫኑ...",
            "Type your question or tap the microphone..."
          )}
          className={inputClass("resize-none")}
        />
        <div className="flex items-center gap-2">
          <Button
            variant={recording ? "danger" : "secondary"}
            onClick={recording ? stopRecording : startRecording}
            disabled={transcribing}
            className="flex-1"
          >
            {recording
              ? t("አቁም", "Stop")
              : transcribing
                ? t("እየተረጎምኩ...", "Transcribing...")
                : t("ድምጽ", "Speak")}
          </Button>
          <Button
            onClick={() => askQuestion(input)}
            disabled={!input.trim() || transcribing}
            className="flex-1"
          >
            {t("ጠይቅ", "Ask")}
          </Button>
        </div>
      </div>
    </div>
  );
}
