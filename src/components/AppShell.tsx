"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { BrandCredits, BrandLogo, BrandWordmark } from "@/components/Brand";
import { cx } from "@/components/ui";
import { BRAND } from "@/lib/brand";

const NAV = [
  { href: "/", label: "Painel", icon: "M3 12l9-8 9 8M5 10v10h14V10" },
  { href: "/professores", label: "Professores", icon: "M16 20v-2a4 4 0 0 0-8 0v2M12 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6" },
  { href: "/cadastros", label: "Cadastros", icon: "M4 6h16M4 12h16M4 18h10" },
  { href: "/aulas", label: "Plano de aulas", icon: "M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2" },
  { href: "/gerar", label: "Gerar grade", icon: "M13 2 3 14h7l-1 8 10-12h-7l1-8z" },
  { href: "/configuracao", label: "Configuração", icon: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M10 3h4l1 3 3-1 2 3-2 3 2 3-2 3-3-1-1 3h-4l-1-3-3 1-2-3 2-3-2-3 2-3 3 1z" },
  { href: "/arquitetura", label: "Arquitetura", icon: "M12 6v14m0-14C9 4 6 4 3 6v14c3-2 6-2 9 0m0-14c3-2 6-2 9 0v14c-3-2-6-2-9 0" },
];

function Icon({ path, className }: { path: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={cx("h-4 w-4 shrink-0", className)} aria-hidden="true">
      <path d={path} />
    </svg>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const active = (href: string) => href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col overflow-y-auto border-r border-white/5 bg-[#06172d] px-3 py-4 lg:flex">
        <Link href="/" aria-label={`${BRAND.name} — Painel`} className="mx-1 mb-5 rounded-xl focus-visible:outline-2 focus-visible:outline-brand-400">
          <BrandLogo priority className="w-full rounded-xl" />
          <p className="mt-3 text-center text-[10px] font-medium uppercase tracking-[0.18em] text-slate-400">Horários escolares inteligentes</p>
        </Link>

        <p className="px-3 pb-2 text-[9px] font-semibold uppercase tracking-[0.2em] text-slate-500">Sua escola</p>
        <nav className="flex flex-1 flex-col gap-1" aria-label="Navegação principal">
          {NAV.map((item) => (
            <Link key={item.href} href={item.href} aria-current={active(item.href) ? "page" : undefined}
              className={cx("flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors", active(item.href) ? "bg-brand-500/15 text-brand-200 ring-1 ring-inset ring-brand-400/25" : "text-slate-300 hover:bg-white/5 hover:text-white")}>
              <Icon path={item.icon} />
              {item.label}
              {active(item.href) && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-brand-400" />}
            </Link>
          ))}
        </nav>

        <Link href="/projeto" aria-current={active("/projeto") ? "page" : undefined}
          className={cx("mt-5 flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-xs font-medium transition-colors", active("/projeto") ? "border-brand-400/30 bg-brand-500/10 text-brand-200" : "border-white/10 text-slate-300 hover:border-white/20 hover:bg-white/5")}>
          <Icon path="M9 18 3 12l6-6m6 12 6-6-6-6m-2-3-2 18" />
          Projeto e GitHub
          <span className="ml-auto text-slate-500">↗</span>
        </Link>
        <div className="mx-2 mt-4 border-t border-white/10 pt-4">
          <p className="text-[10px] text-slate-500">Créditos do projeto</p>
          <p className="mt-1 text-xs font-medium text-slate-300">{BRAND.author}</p>
          <p className="mt-0.5 text-[10px] text-slate-500">{BRAND.location}</p>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-ink-200 bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
          <div className="flex items-center justify-between gap-3">
            <Link href="/" aria-label={`${BRAND.name} — Painel`}><BrandWordmark /></Link>
            <Link href="/projeto" className="rounded-lg border border-ink-200 px-2.5 py-1.5 text-xs text-ink-600">Projeto e GitHub</Link>
          </div>
          <nav className="mt-3 flex gap-1 overflow-x-auto" aria-label="Navegação mobile">
            {NAV.map((item) => (
              <Link key={item.href} href={item.href} aria-current={active(item.href) ? "page" : undefined}
                className={cx("whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium", active(item.href) ? "bg-[#082a59] text-white" : "text-ink-600 hover:bg-ink-100")}>{item.label}</Link>
            ))}
          </nav>
        </header>

        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 lg:px-8">{children}</main>
        <footer className="mx-4 flex flex-wrap items-center justify-between gap-2 border-t border-ink-200 py-5 lg:mx-8">
          <p className="text-[11px] text-ink-400"><span className="font-semibold text-[#082a59]">{BRAND.name}</span> · {BRAND.slogan}</p>
          <BrandCredits className="!text-[11px] text-ink-500" />
        </footer>
      </div>
    </div>
  );
}
