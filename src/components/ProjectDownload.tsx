"use client";

import { strToU8, unzipSync, zipSync } from "fflate";
import { useState } from "react";

import { Button, Notice } from "@/components/ui";

async function toDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Falha ao ler o logotipo."));
    reader.onerror = () => reject(new Error("Falha ao ler o logotipo."));
    reader.readAsDataURL(blob);
  });
}

export function ProjectDownload({ href }: { href: string | null }) {
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function download() {
    if (!href) return;
    setDownloading(true);
    setError(null);
    try {
      const response = await fetch(href, { cache: "no-store" });
      if (!response.ok) throw new Error("O pacote não está disponível neste ambiente. Consulte o guia do projeto para gerá-lo localmente.");
      let blob = await response.blob();

      // Atualiza somente a imagem da marca no snapshot; nunca consulta cadastros da escola.
      const brandResponse = await fetch("/api/brand", { cache: "no-store" });
      if (!brandResponse.ok) throw new Error("Não foi possível conferir a marca do projeto. Tente baixar novamente.");
      const brand = await brandResponse.json() as { hasCustomLogo: boolean };
      if (brand.hasCustomLogo) {
        const logoResponse = await fetch("/api/brand/logo", { cache: "no-store" });
        if (!logoResponse.ok) throw new Error("Não foi possível incluir seu logotipo no pacote.");
        const logo = await logoResponse.blob();
        const dataUrl = await toDataUrl(logo);
        const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
        files["aulacerta/public/brand/aulacerta-logo.png"] = new Uint8Array(await logo.arrayBuffer());
        files["aulacerta/public/brand/aulacerta-logo.svg"] = strToU8(
          `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 650"><image width="1200" height="650" preserveAspectRatio="xMidYMid meet" href="${dataUrl}"/></svg>`,
        );
        blob = new Blob([new Uint8Array(zipSync(files, { level: 6 }))], { type: "application/zip" });
      }

      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "aulacerta.zip";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Falha ao baixar o projeto.");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="space-y-3">
      <Button loading={downloading} disabled={!href} onClick={download} className="w-full sm:w-auto">
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" /></svg>
        {downloading ? "Preparando arquivo…" : "Baixar projeto AulaCerta (.zip)"}
      </Button>
      {!href && <Notice tone="info">O pacote não está habilitado neste ambiente. Na pasta do código, execute o assistente de exportação descrito no README.</Notice>}
      {error && <Notice tone="danger">{error}</Notice>}
    </div>
  );
}
