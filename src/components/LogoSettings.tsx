"use client";

import { useRef, useState } from "react";

import { BrandLogo } from "@/components/Brand";
import { Button, Notice } from "@/components/ui";
import { api, useFetch } from "@/lib/client";

export function LogoSettings() {
  const brand = useFetch<{ hasCustomLogo: boolean }>("/api/brand");
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "danger"; text: string } | null>(null);

  async function save() {
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      setNotice({ tone: "danger", text: "Escolha uma imagem de até 3 MB." });
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      const form = new FormData();
      form.set("logo", file);
      const response = await fetch("/api/brand/logo", { method: "PUT", body: form });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Não foi possível salvar o logotipo.");
      setFile(null);
      if (input.current) input.current.value = "";
      window.dispatchEvent(new Event("aulacerta:brand"));
      await brand.reload();
      setNotice({ tone: "success", text: "Logotipo salvo! A imagem já aparece na aplicação e nos próximos PDFs." });
    } catch (error) {
      setNotice({ tone: "danger", text: error instanceof Error ? error.message : "Falha ao salvar o logotipo." });
    } finally {
      setSaving(false);
    }
  }

  async function restore() {
    setSaving(true);
    setNotice(null);
    try {
      await api("/api/brand/logo", { method: "DELETE" });
      await brand.reload();
      window.dispatchEvent(new Event("aulacerta:brand"));
      setNotice({ tone: "success", text: "Versão vetorial restaurada." });
    } catch (error) {
      setNotice({ tone: "danger", text: error instanceof Error ? error.message : "Falha ao restaurar a marca." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex min-h-44 items-center justify-center rounded-xl bg-[#071a33] p-4">
        <BrandLogo className="max-h-44 w-80" />
      </div>
      <div className="flex items-center gap-2">
        <span className={`h-1.5 w-1.5 rounded-full ${brand.data?.hasCustomLogo ? "bg-brand-500" : "bg-amber-400"}`} />
        <p className="text-xs font-medium text-ink-600">{brand.loading ? "Carregando identidade visual…" : brand.data?.hasCustomLogo ? "Logotipo personalizado aplicado" : "Versão vetorial da referência"}</p>
      </div>
      <p className="text-xs leading-relaxed text-ink-500">Para usar exatamente o arquivo original anexado, selecione a imagem abaixo. Ela será salva no banco e aplicada ao menu, ao portal e aos relatórios.</p>
      {brand.error && <Notice tone="danger">{brand.error}</Notice>}
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      <label htmlFor="aulacerta-logo" className="block rounded-xl border border-dashed border-ink-300 bg-ink-50 px-3 py-4 text-xs text-ink-500">
        <span className="mb-2 block font-medium text-ink-700">Arquivo do logotipo</span>
        <input ref={input} id="aulacerta-logo" type="file" accept="image/png,image/jpeg,image/webp" disabled={saving}
          onChange={(event) => { setFile(event.target.files?.[0] ?? null); setNotice(null); }}
          className="block w-full text-xs file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-ink-700 file:shadow-sm" />
        <span className="mt-2 block text-[11px] text-ink-400">PNG, JPG ou WebP · Até 3 MB</span>
      </label>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={save} loading={saving} disabled={!file}>Aplicar logotipo original</Button>
        {brand.data?.hasCustomLogo && <Button size="sm" variant="ghost" onClick={restore} disabled={saving}>Restaurar versão vetorial</Button>}
      </div>
    </div>
  );
}
