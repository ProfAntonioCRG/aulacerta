"use client";

import { useEffect, useState } from "react";

import { Button, Card, Field, Input, Notice, Select, Spinner } from "@/components/ui";
import { api, useFetch } from "@/lib/client";
import { DEFAULT_ENGINE, DEFAULT_HAF_TABLE, DEFAULT_WEIGHTS, WEEKDAY_LABELS, type Weights } from "@/lib/types";

type School = {
  id: number;
  name: string;
  year: string;
  weekdays: number[];
  notifyEmail: string | null;
  notifyWhatsapp: string | null;
  weights: Weights;
  engine: typeof DEFAULT_ENGINE;
  hafTable: { regency: number; haf: number }[];
};

type Shift = {
  id: number;
  name: string;
  color: string;
  periods: {
    id: number;
    periodIndex: number;
    startTime: string;
    endTime: string;
    isBreak: boolean;
  }[];
};

type Site = { id: number; name: string; address: string | null };
type Distance = { id: number; fromSiteId: number; toSiteId: number; minutes: number };

const WEIGHT_META: { key: keyof Weights; label: string; hint: string }[] = [
  { key: "teacherWindows", label: "Janelas do professor", hint: "Peso para reduzir horários vagos entre aulas" },
  { key: "classWindows", label: "Janelas da turma", hint: "Peso para evitar buracos no dia do aluno" },
  { key: "sameSubjectDay", label: "Mesma disciplina no dia", hint: "Evita repetir a matéria no mesmo dia" },
  { key: "heavyLate", label: "Disciplinas pesadas tarde", hint: "Prioriza Matemática, Português etc. no início" },
  { key: "doubleLessons", label: "Aulas geminadas", hint: "Recompensa encaixar 2 períodos seguidos" },
  { key: "siteChange", label: "Troca de sede", hint: "Penaliza o professor que muda de unidade no dia" },
  { key: "consecutiveDays", label: "Dias consecutivos", hint: "Evita a mesma disciplina em dias seguidos" },
];

export default function SettingsPage() {
  const school = useFetch<School>("/api/school");
  const shifts = useFetch<Shift[]>("/api/shifts");
  const sitesState = useFetch<{ sites: Site[]; distances: Distance[] }>("/api/sites");

  const [form, setForm] = useState<School | null>(null);
  const [savingSchool, setSavingSchool] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "danger"; text: string } | null>(null);

  const [newShift, setNewShift] = useState({ name: "", color: "#2563eb" });
  const [editShift, setEditShift] = useState<Shift | null>(null);
  const [savingShift, setSavingShift] = useState(false);

  const [newSite, setNewSite] = useState({ name: "", address: "" });
  const [siteName, setSiteName] = useState<Record<number, string>>({});
  const [distanceDraft, setDistanceDraft] = useState<Record<string, string>>({});

  // sincroniza o formulário com os dados carregados (padrão de ajuste durante o render)
  const [formSource, setFormSource] = useState<School | null>(null);
  if (school.data && school.data !== formSource) {
    setFormSource(school.data);
    setForm(school.data);
  }

  const [siteSource, setSiteSource] = useState<{ sites: Site[]; distances: Distance[] } | null>(null);
  if (sitesState.data && sitesState.data !== siteSource) {
    setSiteSource(sitesState.data);
    const names: Record<number, string> = {};
    for (const s of sitesState.data.sites) names[s.id] = s.name;
    setSiteName(names);
  }

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(t);
  }, [notice]);

  async function saveSchool() {
    if (!form) return;
    setSavingSchool(true);
    try {
      await api("/api/school", {
        method: "PATCH",
        json: {
          name: form.name,
          year: form.year,
          weekdays: form.weekdays,
          notifyEmail: form.notifyEmail,
          notifyWhatsapp: form.notifyWhatsapp,
          weights: form.weights,
          engine: form.engine,
          hafTable: form.hafTable,
        },
      });
      await school.reload();
      setNotice({ tone: "success", text: "Configurações salvas." });
    } catch (error) {
      setNotice({ tone: "danger", text: error instanceof Error ? error.message : "Falha ao salvar" });
    } finally {
      setSavingSchool(false);
    }
  }

  async function createShift() {
    if (!newShift.name.trim()) return;
    try {
      await api("/api/shifts", {
        method: "POST",
        json: {
          name: newShift.name,
          color: newShift.color,
          periods: [
            { periodIndex: 1, startTime: "07:00", endTime: "07:50" },
            { periodIndex: 2, startTime: "07:50", endTime: "08:40" },
          ],
        },
      });
      setNewShift({ name: "", color: "#2563eb" });
      await shifts.reload();
      setNotice({ tone: "success", text: "Turno criado. Ajuste os horários abaixo." });
    } catch (error) {
      setNotice({ tone: "danger", text: error instanceof Error ? error.message : "Falha ao criar turno" });
    }
  }

  async function saveShiftPeriods() {
    if (!editShift) return;
    setSavingShift(true);
    try {
      await api(`/api/shifts/${editShift.id}`, {
        method: "PATCH",
        json: { periods: editShift.periods },
      });
      await shifts.reload();
      setEditShift(null);
      setNotice({ tone: "success", text: "Horários do turno atualizados." });
    } catch (error) {
      setNotice({ tone: "danger", text: error instanceof Error ? error.message : "Falha ao salvar turno" });
    } finally {
      setSavingShift(false);
    }
  }

  async function removeShift(shift: Shift) {
    if (!confirm(`Excluir o turno ${shift.name}? As turmas ficarão sem turno.`)) return;
    try {
      await api(`/api/shifts/${shift.id}`, { method: "DELETE" });
      await shifts.reload();
    } catch (error) {
      setNotice({ tone: "danger", text: error instanceof Error ? error.message : "Falha ao excluir" });
    }
  }

  async function createSite() {
    if (!newSite.name.trim()) return;
    try {
      await api("/api/sites", { method: "POST", json: newSite });
      setNewSite({ name: "", address: "" });
      await sitesState.reload();
      setNotice({ tone: "success", text: "Sede cadastrada." });
    } catch (error) {
      setNotice({ tone: "danger", text: error instanceof Error ? error.message : "Falha ao cadastrar sede" });
    }
  }

  async function saveSite(site: Site, distances?: { toSiteId: number; minutes: number }[]) {
    try {
      await api(`/api/sites?id=${site.id}`, {
        method: "PATCH",
        json: { name: siteName[site.id] ?? site.name, distances },
      });
      await sitesState.reload();
      setNotice({ tone: "success", text: "Sede atualizada." });
    } catch (error) {
      setNotice({ tone: "danger", text: error instanceof Error ? error.message : "Falha ao atualizar sede" });
    }
  }

  async function removeSite(site: Site) {
    if (!confirm(`Excluir a sede ${site.name}?`)) return;
    try {
      await api(`/api/sites?id=${site.id}`, { method: "DELETE" });
      await sitesState.reload();
    } catch (error) {
      setNotice({ tone: "danger", text: error instanceof Error ? error.message : "Falha ao excluir" });
    }
  }

  if (school.loading || !form) {
    return (
      <div className="flex items-center gap-2 py-20 text-sm text-ink-500">
        <Spinner /> Carregando configurações...
      </div>
    );
  }

  const weights = { ...DEFAULT_WEIGHTS, ...form.weights };
  const engine = { ...DEFAULT_ENGINE, ...form.engine };
  const sites = sitesState.data?.sites ?? [];
  const distances = sitesState.data?.distances ?? [];

  function minutesBetween(a: number, b: number): string {
    return distances.find((d) => d.fromSiteId === a && d.toSiteId === b)?.minutes?.toString() ?? "";
  }

  return (
    <div className="space-y-5">
      <header>
        <p className="text-xs font-medium uppercase tracking-wider text-brand-600">Configuração</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-900">
          Escola, turnos e critérios de otimização
        </h1>
        <p className="mt-1 text-sm text-ink-500">
          Tudo o que o motor precisa para gerar a grade sem conflitos.
        </p>
      </header>

      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Dados da escola" subtitle="Aparecem no cabeçalho do PDF e nas mensagens enviadas.">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nome da escola" className="sm:col-span-2">
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
            <Field label="Ano letivo">
              <Input value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value })} />
            </Field>
            <Field label="E-mail de contato">
              <Input
                value={form.notifyEmail ?? ""}
                onChange={(e) => setForm({ ...form, notifyEmail: e.target.value })}
                placeholder="secretaria@escola.edu.br"
              />
            </Field>
            <Field label="WhatsApp da secretaria" className="sm:col-span-2">
              <Input
                value={form.notifyWhatsapp ?? ""}
                onChange={(e) => setForm({ ...form, notifyWhatsapp: e.target.value })}
                placeholder="(11) 98765-4321"
              />
            </Field>
          </div>

          <div className="mt-4">
            <p className="mb-2 text-xs font-medium text-ink-600">Dias letivos</p>
            <div className="flex flex-wrap gap-2">
              {[2, 3, 4, 5, 6, 7].map((day) => {
                const active = form.weekdays.includes(day);
                return (
                  <button
                    key={day}
                    onClick={() =>
                      setForm({
                        ...form,
                        weekdays: active
                          ? form.weekdays.filter((d) => d !== day)
                          : [...form.weekdays, day].sort((a, b) => a - b),
                      })
                    }
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? "border-brand-600 bg-brand-50 text-brand-700"
                        : "border-ink-200 bg-white text-ink-500 hover:bg-ink-50"
                    }`}
                  >
                    {WEEKDAY_LABELS[day]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-5 flex justify-end">
            <Button loading={savingSchool} onClick={saveSchool}>
              Salvar configurações
            </Button>
          </div>
        </Card>

        <Card
          title="Turnos e períodos de aula"
          subtitle="Os horários definem a grade de cada turma e do portal do professor."
        >
          <div className="space-y-3">
            {(shifts.data ?? []).map((shift) => (
              <div key={shift.id} className="rounded-lg border border-ink-200 p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="h-3 w-3 rounded-full" style={{ backgroundColor: shift.color }} />
                    <p className="text-sm font-semibold text-ink-900">{shift.name}</p>
                    <span className="text-xs text-ink-400">
                      {shift.periods.filter((p) => !p.isBreak).length} aulas ·{" "}
                      {shift.periods.find((p) => p.isBreak) ? "com recreio" : "sem recreio"}
                    </span>
                  </div>
                  <div className="flex gap-1.5">
                    <Button size="sm" variant="outline" onClick={() => setEditShift({ ...shift, periods: shift.periods.map((p) => ({ ...p })) })}>
                      Editar horários
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => removeShift(shift)}>
                      Excluir
                    </Button>
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {shift.periods.map((p) => (
                    <span
                      key={p.id}
                      className={`rounded-md px-2 py-1 text-[11px] ${
                        p.isBreak ? "bg-amber-50 text-amber-700" : "bg-ink-100 text-ink-600"
                      }`}
                    >
                      {p.isBreak ? "Recreio" : `${p.periodIndex}ª`} {p.startTime}–{p.endTime}
                    </span>
                  ))}
                </div>
              </div>
            ))}

            <div className="flex flex-wrap items-end gap-2 rounded-lg border border-dashed border-ink-200 p-3">
              <Field label="Novo turno" className="flex-1">
                <Input
                  value={newShift.name}
                  onChange={(e) => setNewShift({ ...newShift, name: e.target.value })}
                  placeholder="Noite"
                />
              </Field>
              <Field label="Cor">
                <input
                  type="color"
                  value={newShift.color}
                  onChange={(e) => setNewShift({ ...newShift, color: e.target.value })}
                  className="h-9 w-16 cursor-pointer rounded-lg border border-ink-200 bg-white p-1"
                />
              </Field>
              <Button variant="outline" onClick={createShift}>
                Criar turno
              </Button>
            </div>
          </div>
        </Card>
      </div>

      {editShift && (
        <Card
          title={`Horários — ${editShift.name}`}
          subtitle="Inclua o recreio como um período marcado como intervalo."
          actions={
            <>
              <Button size="sm" variant="ghost" onClick={() => setEditShift(null)}>
                Cancelar
              </Button>
              <Button
                size="sm"
                onClick={() =>
                  setEditShift({
                    ...editShift,
                    periods: [
                      ...editShift.periods,
                      {
                        id: 0,
                        periodIndex: editShift.periods.length + 1,
                        startTime: "12:30",
                        endTime: "13:20",
                        isBreak: false,
                      },
                    ],
                  })
                }
              >
                + Período
              </Button>
              <Button size="sm" loading={savingShift} onClick={saveShiftPeriods}>
                Salvar horários
              </Button>
            </>
          }
        >
          <div className="space-y-2">
            {editShift.periods.map((p, idx) => (
              <div key={idx} className="flex flex-wrap items-center gap-2">
                <span className="w-16 text-xs text-ink-500">{p.isBreak ? "Intervalo" : `${idx + 1}ª aula`}</span>
                <Input
                  type="time"
                  className="w-32"
                  value={p.startTime}
                  onChange={(e) => {
                    const periods = editShift.periods.map((x, i) => (i === idx ? { ...x, startTime: e.target.value } : x));
                    setEditShift({ ...editShift, periods });
                  }}
                />
                <span className="text-xs text-ink-400">até</span>
                <Input
                  type="time"
                  className="w-32"
                  value={p.endTime}
                  onChange={(e) => {
                    const periods = editShift.periods.map((x, i) => (i === idx ? { ...x, endTime: e.target.value } : x));
                    setEditShift({ ...editShift, periods });
                  }}
                />
                <label className="inline-flex items-center gap-1.5 text-xs text-ink-600">
                  <input
                    type="checkbox"
                    className="h-3.5 w-3.5 rounded border-ink-300 text-brand-600"
                    checked={p.isBreak}
                    onChange={(e) => {
                      const periods = editShift.periods.map((x, i) =>
                        i === idx ? { ...x, isBreak: e.target.checked } : x,
                      );
                      setEditShift({ ...editShift, periods });
                    }}
                  />
                  Recreio
                </label>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    const periods = editShift.periods
                      .filter((_, i) => i !== idx)
                      .map((x, i) => ({ ...x, periodIndex: i + 1 }));
                    setEditShift({ ...editShift, periods });
                  }}
                >
                  Remover
                </Button>
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card
          title="Sedes / unidades"
          subtitle="O tempo de deslocamento entre sedes vira restrição rígida na geração."
        >
          <div className="space-y-2">
            {sites.map((site) => (
              <div key={site.id} className="rounded-lg border border-ink-200 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    className="max-w-56"
                    value={siteName[site.id] ?? site.name}
                    onChange={(e) => setSiteName({ ...siteName, [site.id]: e.target.value })}
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => saveSite(site)}
                  >
                    Renomear
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => removeSite(site)}>
                    Excluir
                  </Button>
                </div>
                {sites.length > 1 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {sites
                      .filter((s) => s.id !== site.id)
                      .map((other) => (
                        <div key={other.id} className="flex items-center gap-1.5">
                          <span className="text-[11px] text-ink-500">→ {other.name}</span>
                          <Input
                            className="w-20 py-1 text-xs"
                            type="number"
                            min={0}
                            placeholder="min"
                            defaultValue={minutesBetween(site.id, other.id)}
                            onChange={(e) =>
                              setDistanceDraft({ ...distanceDraft, [`${site.id}-${other.id}`]: e.target.value })
                            }
                          />
                          <span className="text-[11px] text-ink-400">min</span>
                        </div>
                      ))}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        const list = sites
                          .filter((s) => s.id !== site.id)
                          .map((other) => ({
                            toSiteId: other.id,
                            minutes: Number(
                              distanceDraft[`${site.id}-${other.id}`] ?? minutesBetween(site.id, other.id) ?? 0,
                            ),
                          }));
                        void saveSite(site, list);
                      }}
                    >
                      Salvar tempos
                    </Button>
                  </div>
                )}
              </div>
            ))}

            <div className="flex flex-wrap items-end gap-2 rounded-lg border border-dashed border-ink-200 p-3">
              <Field label="Nova sede" className="flex-1">
                <Input
                  value={newSite.name}
                  onChange={(e) => setNewSite({ ...newSite, name: e.target.value })}
                  placeholder="Unidade Sul"
                />
              </Field>
              <Field label="Endereço" className="flex-1">
                <Input
                  value={newSite.address}
                  onChange={(e) => setNewSite({ ...newSite, address: e.target.value })}
                  placeholder="Rua..., 100"
                />
              </Field>
              <Button variant="outline" onClick={createSite}>
                Cadastrar
              </Button>
            </div>
          </div>
        </Card>

        <Card
          title="Critérios de qualidade (pesos)"
          subtitle="Quanto maior o peso, mais o otimizador tenta atender àquela preferência."
          actions={
            <Button size="sm" loading={savingSchool} onClick={saveSchool}>
              Salvar pesos
            </Button>
          }
        >
          <div className="space-y-3">
            {WEIGHT_META.map((meta) => (
              <div key={meta.key}>
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs font-medium text-ink-700">{meta.label}</p>
                  <span className="rounded-md bg-ink-100 px-2 py-0.5 text-xs tabular-nums text-ink-600">
                    {weights[meta.key]}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={30}
                  step={1}
                  value={weights[meta.key]}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      weights: { ...weights, [meta.key]: Number(e.target.value) },
                    })
                  }
                  className="mt-1 w-full"
                />
                <p className="text-[11px] text-ink-400">{meta.hint}</p>
              </div>
            ))}
          </div>

          <div className="mt-5 border-t border-ink-100 pt-4">
            <p className="mb-2 text-xs font-semibold text-ink-700">Parâmetros do motor</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Tentativas (restarts)">
                <Select
                  value={engine.restarts}
                  onChange={(e) => setForm({ ...form, engine: { ...engine, restarts: Number(e.target.value) } })}
                >
                  {[1, 2, 3, 5, 8].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Iterações de refinamento">
                <Select
                  value={engine.iterations}
                  onChange={(e) => setForm({ ...form, engine: { ...engine, iterations: Number(e.target.value) } })}
                >
                  {[500, 1000, 2500, 5000, 10000].map((n) => (
                    <option key={n} value={n}>
                      {n.toLocaleString("pt-BR")}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Tempo máximo (ms)">
                <Input
                  type="number"
                  min={1000}
                  max={30000}
                  step={1000}
                  value={engine.timeBudgetMs}
                  onChange={(e) =>
                    setForm({ ...form, engine: { ...engine, timeBudgetMs: Number(e.target.value) } })
                  }
                />
              </Field>
              <Field label="Semente aleatória" hint="Mesma semente = mesma grade">
                <Input
                  type="number"
                  min={1}
                  value={engine.seed}
                  onChange={(e) => setForm({ ...form, engine: { ...engine, seed: Number(e.target.value) } })}
                />
              </Field>
            </div>
          </div>
        </Card>
      </div>

      <Card
        title="Tabela de Hora-Atividade (HAF)"
        subtitle="Defina quantas horas-atividade de planejamento o professor recebe conforme as horas-aula em regência. Ajuste para a regra da sua região/cidade."
        actions={
          <Button size="sm" loading={savingSchool} onClick={saveSchool}>
            Salvar tabela HAF
          </Button>
        }
      >
        <p className="mb-3 text-xs text-ink-500">
          Exemplo (padrão 15/5): 3 aulas em sala = 1 HAF; 5 aulas = 2 HAF; 10 aulas = 3 HAF. A HAF aparece no horário do professor, mas não no horário da turma.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full max-w-xl text-sm">
            <thead>
              <tr className="border-b border-ink-100 text-left text-xs uppercase tracking-wide text-ink-400">
                <th className="px-3 py-2 font-medium">Horas-aula (regência)</th>
                <th className="px-3 py-2 font-medium">Horas-atividade (HAF)</th>
                <th className="px-3 py-2 font-medium"></th>
              </tr>
            </thead>
            <tbody>
              {(form.hafTable ?? DEFAULT_HAF_TABLE).map((row, idx) => (
                <tr key={idx} className="border-b border-ink-100 last:border-0">
                  <td className="px-3 py-1.5">
                    <input
                      type="number"
                      min={1}
                      className="w-24 rounded-lg border border-ink-200 px-2 py-1 text-sm"
                      value={row.regency}
                      onChange={(e) => {
                        const table = [...(form.hafTable ?? DEFAULT_HAF_TABLE)];
                        table[idx] = { ...table[idx], regency: Number(e.target.value) || 0 };
                        setForm({ ...form, hafTable: table.sort((a, b) => a.regency - b.regency) });
                      }}
                    />
                  </td>
                  <td className="px-3 py-1.5">
                    <input
                      type="number"
                      min={0}
                      className="w-24 rounded-lg border border-ink-200 px-2 py-1 text-sm"
                      value={row.haf}
                      onChange={(e) => {
                        const table = [...(form.hafTable ?? DEFAULT_HAF_TABLE)];
                        table[idx] = { ...table[idx], haf: Number(e.target.value) || 0 };
                        setForm({ ...form, hafTable: table });
                      }}
                    />
                  </td>
                  <td className="px-3 py-1.5">
                    <button
                      className="text-xs text-red-600 hover:underline"
                      onClick={() => {
                        const table = [...(form.hafTable ?? DEFAULT_HAF_TABLE)].filter((_, i) => i !== idx);
                        setForm({ ...form, hafTable: table });
                      }}
                    >
                      remover
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              const table = [...(form.hafTable ?? DEFAULT_HAF_TABLE)];
              const last = table[table.length - 1] ?? { regency: 0, haf: 0 };
              table.push({ regency: last.regency + 1, haf: last.haf });
              setForm({ ...form, hafTable: table });
            }}
          >
            + Adicionar linha
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setForm({ ...form, hafTable: DEFAULT_HAF_TABLE })}
          >
            Restaurar padrão 15/5
          </Button>
        </div>
      </Card>
    </div>
  );
}
