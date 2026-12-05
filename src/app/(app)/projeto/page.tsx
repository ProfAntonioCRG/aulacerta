import { access } from "node:fs/promises";
import path from "node:path";

import Link from "next/link";

import { BrandCredits, BrandWordmark } from "@/components/Brand";
import { LogoSettings } from "@/components/LogoSettings";
import { ProjectDownload } from "@/components/ProjectDownload";
import { Badge, Card } from "@/components/ui";
import { BRAND } from "@/lib/brand";

export const dynamic = "force-dynamic";
export const metadata = { title: "Projeto e GitHub" };

const githubUrl = `https://github.com/new?name=${BRAND.repositoryName}&description=${encodeURIComponent(`${BRAND.name} — Horários escolares. ${BRAND.credits}.`)}`;

export default async function ProjectPage() {
  let downloadHref: string | null = null;
  if (process.env.AULACERTA_ENABLE_SOURCE_DOWNLOAD === "true") {
    downloadHref = "/api/project/download";
  } else {
    try {
      await access(path.join(process.cwd(), "public/downloads/aulacerta.zip"));
      downloadHref = "/downloads/aulacerta.zip";
    } catch {
      // Hospedagens públicas podem remover o pacote de transferência.
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-medium uppercase tracking-wider text-brand-600">Identidade e código-fonte</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-900">O seu projeto, com a sua marca.</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-500">AulaCerta está preparado para dar o próximo passo. Personalize o logotipo e leve o código completo para o seu GitHub.</p>
      </header>

      <section className="flex flex-wrap items-center justify-between gap-5 rounded-2xl border border-ink-200 bg-white px-6 py-5">
        <div>
          <BrandWordmark />
          <p className="mt-2 text-xs text-ink-500">{BRAND.slogan}</p>
        </div>
        <div className="border-l-2 border-brand-300 pl-4">
          <p className="text-[10px] font-medium uppercase tracking-widest text-ink-400">Créditos do projeto</p>
          <p className="mt-1 text-sm font-semibold text-[#082a59]">{BRAND.author}</p>
          <p className="mt-0.5 text-xs text-ink-500">{BRAND.location}</p>
        </div>
      </section>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.55fr)_minmax(290px,1fr)]">
        <div className="space-y-5">
          <Card title="Levar para o GitHub" subtitle="Código completo, documentado e sem credenciais." actions={<Badge tone="warning">Publicação pendente</Badge>}>
            <div className="flex gap-3 rounded-xl border border-amber-100 bg-amber-50/70 p-4">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-amber-300 text-xs font-semibold text-amber-700">i</span>
              <p className="text-xs leading-relaxed text-amber-900">Não há uma conta do GitHub conectada a este ambiente. O repositório ainda <strong>não foi criado nem enviado</strong>. Você pode publicar com segurança pela sua própria conta usando o pacote abaixo.</p>
            </div>

            <ol className="mt-6 space-y-6">
              <li className="flex gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#edf3fa] text-xs font-semibold text-[#082a59]">1</span>
                <div className="min-w-0 flex-1">
                  <h2 className="pt-1 text-sm font-semibold text-ink-800">Baixe o projeto completo</h2>
                  <p className="mt-1 text-xs leading-relaxed text-ink-500">Inclui o código, os arquivos da marca, o schema do banco, o README e as instruções de instalação.</p>
                  <div className="mt-3"><ProjectDownload href={downloadHref} /></div>
                  <p className="mt-2 text-[11px] text-ink-400">Extraia a pasta “aulacerta” antes de continuar.</p>
                </div>
              </li>
              <li className="flex gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#edf3fa] text-xs font-semibold text-[#082a59]">2</span>
                <div className="pt-1">
                  <h2 className="text-sm font-semibold text-ink-800">Abra no GitHub Desktop</h2>
                  <p className="mt-1 text-xs leading-relaxed text-ink-500">Entre na sua conta, escolha <strong>File → Add local repository</strong> e selecione a pasta extraída. Se necessário, use “create a repository here”.</p>
                  <a href="https://desktop.github.com/" target="_blank" rel="noreferrer" className="mt-2 inline-flex text-xs font-semibold text-[#16508f] hover:underline">Baixar GitHub Desktop ↗</a>
                </div>
              </li>
              <li className="flex gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#edf3fa] text-xs font-semibold text-[#082a59]">3</span>
                <div className="pt-1">
                  <h2 className="text-sm font-semibold text-ink-800">Publique como “aulacerta”</h2>
                  <p className="mt-1 text-xs leading-relaxed text-ink-500">Clique em <strong>Publish repository</strong>, use o nome <strong>aulacerta</strong> e mantenha <strong>Keep this code private</strong> marcado. Depois confira em “View on GitHub”.</p>
                  <p className="mt-2 text-[11px] leading-relaxed text-ink-400">Prefere terminal? O pacote inclui um assistente em scripts/publicar-github.mjs e o passo a passo em docs/GITHUB.md.</p>
                </div>
              </li>
            </ol>

            <div className="mt-6 flex flex-wrap gap-2 border-t border-ink-100 pt-4">
              <a href={githubUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-ink-200 bg-white px-3 py-2 text-xs font-medium text-ink-700 transition-colors hover:bg-ink-50">
                <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M9 18 3 12l6-6m6 12 6-6-6-6m-2-3-2 18" /></svg>
                Criar repositório pelo navegador ↗
              </a>
              <Link href="/arquitetura" className="inline-flex items-center rounded-lg px-3 py-2 text-xs font-medium text-ink-500 hover:bg-ink-50">Ver arquitetura do aplicativo</Link>
            </div>
          </Card>

          <div className="grid gap-4 sm:grid-cols-2">
            <Card>
              <p className="text-xs font-semibold text-brand-700">✓ Somente o projeto</p>
              <p className="mt-2 text-xs leading-relaxed text-ink-500">O ZIP não contém senhas, arquivo .env, banco de dados, cadastros reais, tokens dos professores ou PDFs. Não é um backup dos registros da escola.</p>
            </Card>
            <Card>
              <p className="text-xs font-semibold text-[#16508f]">GitHub guarda o código</p>
              <p className="mt-2 text-xs leading-relaxed text-ink-500">Para manter o aplicativo online, você também precisará de hospedagem Node.js e PostgreSQL. Este projeto não roda no GitHub Pages.</p>
            </Card>
          </div>
          <p className="px-1 text-[11px] leading-relaxed text-ink-400">Esta versão ainda não exige login. Antes de colocar dados reais em uma hospedagem pública, adicione autenticação ou proteção de acesso.</p>
        </div>

        <Card title="Logotipo do AulaCerta" subtitle="Sua identidade também nos relatórios PDF.">
          <LogoSettings />
          <div className="mt-5 border-t border-ink-100 pt-4"><BrandCredits className="leading-relaxed text-ink-400" /></div>
        </Card>
      </div>
    </div>
  );
}
