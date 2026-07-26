"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useLang } from "@/components/language-provider";
import { Badge, Card, Notice } from "@/components/ui";
import { apiGet } from "@/lib/client/api";

interface StatusResponse {
  mode: "mock" | "live" | "mixed";
  integrations: Record<string, boolean>;
  kb: {
    version: string;
    services: number;
    documents: number;
    translationStatus: string;
  };
}

const FEATURES = [
  {
    href: "/assistant",
    am: "የድምጽ አማካሪ",
    en: "Voice assistant",
    descAm:
      "በአማርኛ ጠይቁ፦ ምን ሰነድ ያስፈልጋል፣ ደረጃው ምን ይመስላል። መልሱ ከተረጋገጠ መረጃ ብቻ ይመጣል።",
    descEn:
      "Ask in Amharic which documents you need and what the steps are. Answers come only from verified procedure text.",
    tierAm: "ነጻ",
    tierEn: "Free",
    tone: "brand" as const,
  },
  {
    href: "/reader",
    am: "ሰነድ አንባቢ",
    en: "Document reader",
    descAm:
      "የሰነድዎን ፎቶ አንሱ፤ ምን እንደሆነ፣ ምን እንደሚል እና ቀጣዩ እርምጃ ምን እንደሆነ በአማርኛ ይነግርዎታል።",
    descEn:
      "Photograph a document and get a plain-Amharic explanation of what it is, what it says, and what to do next.",
    tierAm: "ነጻ",
    tierEn: "Free",
    tone: "brand" as const,
  },
  {
    href: "/forms",
    am: "ቅጽ መሙላት",
    en: "E-form filler",
    descAm:
      "የቀበሌ ቅጾችን ከቤትዎ ይሙሉ፤ ተዘጋጅቶ ያትሙ። ከመታወቂያዎ የተነበበ መረጃ በራሱ ይሞላል።",
    descEn:
      "Fill kebele forms at home and print them ready to submit. Details read from your ID prefill automatically.",
    tierAm: "የሚከፈልበት",
    tierEn: "Paid",
    tone: "gold" as const,
  },
  {
    href: "/errands",
    am: "አስፈጻሚ መቅጠር",
    en: "Hire a runner",
    descAm:
      "ወደ ቀበሌ መሄድ ካልቻሉ የተረጋገጠ አስፈጻሚ ተርታውን ይጠብቅልዎታል። ክፍያው እስኪጠናቀቅ ይያዛል።",
    descEn:
      "Can't go yourself? A vetted runner queues on your behalf. Payment is held until you confirm it's done.",
    tierAm: "የሚከፈልበት",
    tierEn: "Paid",
    tone: "gold" as const,
  },
];

export default function HomePage() {
  const { t, lang } = useLang();
  const [status, setStatus] = useState<StatusResponse | null>(null);

  useEffect(() => {
    apiGet<StatusResponse>("/api/status")
      .then(setStatus)
      .catch(() => setStatus(null));
  }, []);

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-line bg-gradient-to-b from-surface to-ink p-5">
        <p className="text-xs uppercase tracking-widest text-brand">
          {t("የቀበሌ ወረቀት ሥራ", "Kebele paperwork")}
        </p>
        <h1 className="mt-2 text-2xl font-semibold leading-snug">
          {t(
            "ወደ ቀበሌ ከመሄድ በፊት ምን ማወቅ አለብዎት?",
            "Know exactly what to bring before you go."
          )}
        </h1>
        <p className="mt-2 text-sm text-muted">
          {t(
            "ጠይቁ፣ ሰነድዎን ያስነብቡ፣ ቅጽ ይሙሉ፤ ወይም ወደ ቀበሌ የሚሄድ ሰው ይቅጠሩ።",
            "Ask a question, read your documents, fill a form, or send someone in your place."
          )}
        </p>
        {status ? (
          <div className="mt-4 flex flex-wrap gap-2">
            <Badge tone="brand">
              {status.kb.services} {t("አገልግሎቶች", "services")}
            </Badge>
            <Badge tone="neutral">
              {status.kb.documents} {t("የሰነድ ዓይነቶች", "document types")}
            </Badge>
            <Badge tone={status.mode === "mock" ? "gold" : "brand"}>
              {status.mode === "mock"
                ? t("የሙከራ ሁነታ", "Mock mode")
                : status.mode === "mixed"
                  ? t("ከፊል ቀጥታ", "Partly live")
                  : t("ቀጥታ", "Live")}
            </Badge>
          </div>
        ) : null}
      </section>

      <div className="grid gap-3">
        {FEATURES.map((feature) => (
          <Link key={feature.href} href={feature.href} className="block">
            <Card className="transition hover:border-brand/60">
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-base font-medium">
                  {lang === "am" ? feature.am : feature.en}
                </h2>
                <Badge tone={feature.tone}>
                  {lang === "am" ? feature.tierAm : feature.tierEn}
                </Badge>
              </div>
              <p className="mt-2 text-sm text-muted">
                {lang === "am" ? feature.descAm : feature.descEn}
              </p>
            </Card>
          </Link>
        ))}
      </div>

      {status?.mode === "mock" ? (
        <Notice tone="gold">
          {t(
            "አሁን ሁሉም ውጫዊ አገልግሎቶች በሙከራ መልስ ላይ ናቸው፦ ክፍያ አይቆረጥም፣ ድምጽም ወደ ውጭ አይላክም። ቁልፎቹ ሲገቡ USE_REAL_APIS=true ማድረግ ብቻ ይበቃል።",
            "Every external service is returning a mocked response right now: no money moves and no audio leaves the device. When keys arrive, set USE_REAL_APIS=true."
          )}
        </Notice>
      ) : null}

      {status ? (
        <Notice>
          {t(
            "የአማርኛ ትርጉሞች በአፍ መፍቻ ተናጋሪ መገምገም አለባቸው፦ ",
            "Amharic strings still need native-speaker review: "
          )}
          {status.kb.translationStatus}
        </Notice>
      ) : null}
    </div>
  );
}
