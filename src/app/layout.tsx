import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppHeader, AppNav } from "@/components/app-nav";
import { LanguageProvider } from "@/components/language-provider";

export const metadata: Metadata = {
  title: "ጉዳይ ገዳይ | Guday Geday",
  description:
    "Voice-first Amharic help with kebele paperwork: ask questions, read your documents, fill forms at home, or hire someone to go for you.",
};

export const viewport: Viewport = {
  themeColor: "#0a0e0d",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="am">
      <body className="min-h-dvh antialiased">
        <LanguageProvider>
          <AppHeader />
          <main className="mx-auto w-full max-w-xl px-4 pb-28 pt-5 print:max-w-none print:px-0 print:pb-0">
            {children}
          </main>
          <AppNav />
        </LanguageProvider>
      </body>
    </html>
  );
}
