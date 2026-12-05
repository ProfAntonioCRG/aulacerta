import type { Metadata } from "next";
import type { ReactNode } from "react";

import { BRAND } from "@/lib/brand";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: `${BRAND.name} — Horários escolares inteligentes`,
    template: `%s | ${BRAND.name}`,
  },
  description: `${BRAND.slogan} Gere grades escolares, organize professores, turmas e HAF. ${BRAND.credits}.`,
  applicationName: BRAND.name,
  authors: [{ name: `${BRAND.author} — ${BRAND.location}` }],
  creator: BRAND.author,
  icons: { icon: BRAND.icon, apple: BRAND.icon },
  openGraph: {
    title: `${BRAND.name} — Horários escolares inteligentes`,
    description: BRAND.slogan,
    siteName: BRAND.name,
    locale: "pt_BR",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="bg-ink-100 text-ink-900 antialiased">{children}</body>
    </html>
  );
}
