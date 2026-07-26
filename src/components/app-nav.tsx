"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { LanguageToggle, useLang } from "./language-provider";
import { cx } from "./ui";

const TABS = [
  { href: "/", am: "መነሻ", en: "Home" },
  { href: "/assistant", am: "አማካሪ", en: "Assistant" },
  { href: "/reader", am: "ሰነድ አንባቢ", en: "Reader" },
  { href: "/forms", am: "ቅጾች", en: "Forms" },
  { href: "/errands", am: "አስፈጻሚ", en: "Errands" },
];

export function AppHeader() {
  const { t } = useLang();
  return (
    <header className="no-print sticky top-0 z-10 border-b border-line bg-ink/90 backdrop-blur">
      <div className="mx-auto flex w-full max-w-xl items-center justify-between px-4 py-3">
        <Link href="/" className="flex items-center gap-2">
          <Image
            src="/logo.png"
            alt="Guday Geday logo"
            width={32}
            height={32}
            priority
            className="size-8 rounded-full object-cover"
          />
          <span className="text-sm font-semibold">
            {t("ጉዳይ ገዳይ", "Guday Geday")}
          </span>
        </Link>
        <LanguageToggle />
      </div>
    </header>
  );
}

export function AppNav() {
  const pathname = usePathname();
  const { lang } = useLang();

  return (
    <nav className="no-print fixed inset-x-0 bottom-0 z-10 border-t border-line bg-ink/95 backdrop-blur">
      <ul className="mx-auto flex w-full max-w-xl">
        {TABS.map((tab) => {
          const active =
            tab.href === "/"
              ? pathname === "/"
              : pathname.startsWith(tab.href);
          return (
            <li key={tab.href} className="flex-1">
              <Link
                href={tab.href}
                className={cx(
                  "flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 text-[11px]",
                  active ? "text-brand" : "text-muted"
                )}
              >
                <span
                  className={cx(
                    "h-0.5 w-6 rounded-full",
                    active ? "bg-brand" : "bg-transparent"
                  )}
                />
                {lang === "am" ? tab.am : tab.en}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
