"use client";

import { useEffect, useMemo, useState } from "react";

import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Modal,
  Notice,
  Select,
  Spinner,
} from "@/components/ui";
import { api, useFetch } from "@/lib/client";
import { WEEKDAY_SHORT } from "@/lib/types";

type Teacher = {
  id: number;
  name: string;
  email: string | null;
  whatsapp: string | null;
  color: string;
  siteId: number | null;
  maxHoursPerDay: number;
  maxHoursPerWeek: number;
  portalToken: string;
  availabilityUpdatedAt: string | null;
  active: boolean;
  availableSlots: number;
};

type Site = { id: number; name: string };
type Shift = { id: number; name: string; periods: { id: number; periodIndex: number; startTime: string; endTime: string; isBreak: boolean }[] };
type PlanRow = { id: number; teacherId: number | null; periodsPerWeek: number; classId: number; className: string; subjectId: number; subjectName: string; subjectColor?: string; maxPerDay: number; preferDouble: boolean; doubleCount: number; doubleWeekday: number | null; isAsync: boolean };
type ClassRow = { id: number; name: string };
type SubjectRow = { id: number; name: string };

type FormState = {
  id?: number;
  name: string;
  email: string;
  whatsapp: string;
  color: string;
  siteId: string;
  maxHoursPerDay: number;
  maxHoursPerWeek: number;
};

const EMPTY: FormState = { name: "", email: "", whatsapp: "", color: "#0ea5e9", siteId: "", maxHoursPerDay: 6, maxHoursPerWeek: 24 };

export default function TeachersPage() {
  const teachers = useFetch<Teacher[]>("/api/teachers");
  const sites = useFetch<{ sites: Site[] }>("/api/sites");
  const shifts = useFetch<Shift[]>("/api/shifts");
  const plans = useFetch<PlanRow[]>("/api/lesson-plans");
  const classes = useFetch<ClassRow[]>("/api/classes");
  const subjects = useFetch<SubjectRow[]>("/api/subjects");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [copied, setCopied] = useState<number | null>(null);

  // disponibilidade
  const [availTeacher, setAvailTeacher] = useState<Teacher | null>(null);
  const [availShiftId, setAvailShiftId] = useState<string>("");
  const [availGrid, setAvailGrid] = useState<Record<string, boolean>>({});
  const [availLoading, setAvailLoading] = useState(false);
  const [availSaving, setAvailSaving] = useState(false);

  // atribuições
  const [assignTeacher, setAssignTeacher] = useState<Teacher | null>(null);
  const [assignDraft, setAssignDraft] = useState({ classId: "", subjectId: "", periodsPerWeek: "2", maxPerDay: "2", preferDouble: false, doubleCount: "0", doubleWeekday: "", isAsync: false });
  const [assignSaving, setAssignSaving] = useState(false);

  const list = useMemo(() => {
    const rows = teachers.data ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((t) => t.name.toLowerCase().includes(q) || (t.email ?? "").toLowerCase().includes(q));
  }, [teachers.data, search]);

  const weeklyByTeacher = useMemo(() => {
    const map = new Map<number, number>();
    for (const p of plans.data ?? []) {
      if (p.teacherId == null) continue;
      map.set(p.teacherId, (map.get(p.teacherId) ?? 0) + p.periodsPerWeek);
    }
    return map;
  }, [plans.data]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(t);
  }, [notice]);

  function openCreate() { setForm(EMPTY); setOpen(true); }
  function openEdit(t: Teacher) {
    setForm({ id: t.id, name: t.name, email: t.email ?? "", whatsapp: t.whatsapp ?? "", color: t.color, siteId: t.siteId ? String(t.siteId) : "", maxHoursPerDay: t.maxHoursPerDay, maxHoursPerWeek: t.maxHoursPerWeek });
    setOpen(true);
  }

  async function save() {
    if (!form.name.trim()) { setNotice({ tone: "danger", text: "Informe o nome do professor." }); return; }
    setSaving(true);
    try {
      const payload = { name: form.name, email: form.email || null, whatsapp: form.whatsapp || null, color: form.color, siteId: form.siteId ? Number(form.siteId) : null, maxHoursPerDay: form.maxHoursPerDay, maxHoursPerWeek: form.maxHoursPerWeek };
      if (form.id) await api(`/api/teachers/${form.id}`, { method: "PATCH", json: payload });
      else await api("/api/teachers", { method: "POST", json: payload });
      setOpen(false);
      await teachers.reload();
      setNotice({ tone: "success", text: form.id ? "Professor atualizado." : "Professor cadastrado." });
    } catch (error) {
      setNotice({ tone: "danger", text: error instanceof Error ? error.message : "Falha ao salvar" });
    } finally { setSaving(false); }
  }

  async function remove(t: Teacher) {
    if (!confirm(`Excluir o professor ${t.name}?`)) return;
    try {
      await api(`/api/teachers/${t.id}`, { method: "DELETE" });
      await teachers.reload();
      setNotice({ tone: "success", text: "Professor excluído." });
    } catch (error) {
      setNotice({ tone: "danger", text: error instanceof Error ? error.message : "Falha ao excluir" });
    }
  }

  function portalLink(t: Teacher) { return `${window.location.origin}/portal/${t.portalToken}`; }
  async function copyLink(t: Teacher) {
    try { await navigator.clipboard.writeText(portalLink(t)); setCopied(t.id); setTimeout(() => setCopied(null), 2000); }
    catch { setNotice({ tone: "danger", text: "Não foi possível copiar o link." }); }
  }

  async function openAvailability(t: Teacher) {
    setAvailTeacher(t);
    setAvailShiftId(String(shifts.data?.[0]?.id ?? ""));
    setAvailLoading(true);
    try {
      const res = await api<{ availability: { weekday: number; periodId: number; available: boolean }[] }>(`/api/teachers/${t.id}/availability`);
      const grid: Record<string, boolean> = {};
      for (const a of res.availability) grid[`${a.weekday}|${a.periodId}`] = a.available;
      // por padrão, sem registro = disponível
      for (const sh of shifts.data ?? []) {
        for (const p of sh.periods) {
          if (p.isBreak) continue;
          for (const d of [2, 3, 4, 5, 6, 7]) {
            const k = `${d}|${p.id}`;
            if (grid[k] === undefined) grid[k] = true;
          }
        }
      }
      setAvailGrid(grid);
    } catch (error) {
      setNotice({ tone: "danger", text: error instanceof Error ? error.message : "Falha ao carregar disponibilidade" });
      setAvailTeacher(null);
    } finally { setAvailLoading(false); }
  }

  async function saveAvailability() {
    if (!availTeacher) return;
    setAvailSaving(true);
    try {
      const availability: { weekday: number; periodId: number; available: boolean }[] = [];
      for (const sh of shifts.data ?? []) {
        for (const p of sh.periods) {
          if (p.isBreak) continue;
          for (const d of [2, 3, 4, 5, 6, 7]) {
            availability.push({ weekday: d, periodId: p.id, available: Boolean(availGrid[`${d}|${p.id}`]) });
          }
        }
      }
      await api(`/api/teachers/${availTeacher.id}/availability`, { method: "POST", json: { availability } });
      await teachers.reload();
      setAvailTeacher(null);
      setNotice({ tone: "success", text: "Disponibilidade salva. A geração respeitará esses horários." });
    } catch (error) {
      setNotice({ tone: "danger", text: error instanceof Error ? error.message : "Falha ao salvar" });
    } finally { setAvailSaving(false); }
  }

  const activeShift = shifts.data?.find((s) => String(s.id) === availShiftId);

  const teacherPlans = (assignTeacher ? (plans.data ?? []).filter((p) => p.teacherId === assignTeacher.id) : []);
  const teacherTotal = teacherPlans.reduce((a, p) => a + p.periodsPerWeek, 0);

  async function addAssignment() {
    if (!assignTeacher || !assignDraft.classId || !assignDraft.subjectId) {
      setNotice({ tone: "danger", text: "Selecione a turma e a disciplina." }); return;
    }
    setAssignSaving(true);
    try {
      const dc = Number(assignDraft.doubleCount || 0);
      await api("/api/lesson-plans", { method: "POST", json: {
        classId: Number(assignDraft.classId), subjectId: Number(assignDraft.subjectId), teacherId: assignTeacher.id,
        periodsPerWeek: Number(assignDraft.periodsPerWeek || 2), maxPerDay: Number(assignDraft.maxPerDay || 2),
        preferDouble: assignDraft.preferDouble || dc > 0, doubleCount: dc,
        doubleWeekday: assignDraft.doubleWeekday ? Number(assignDraft.doubleWeekday) : null,
        isAsync: assignDraft.isAsync,
      }});
      setAssignDraft({ classId: "", subjectId: "", periodsPerWeek: "2", maxPerDay: "2", preferDouble: false, doubleCount: "0", doubleWeekday: "", isAsync: false });
      await plans.reload();
      setNotice({ tone: "success", text: "Disciplina atribuída ao professor." });
    } catch (e) { setNotice({ tone: "danger", text: e instanceof Error ? e.message : "Falha ao atribuir" }); }
    finally { setAssignSaving(false); }
  }
  async function removeAssignment(id: number) {
    try { await api(`/api/lesson-plans?id=${id}`, { method: "DELETE" }); await plans.reload(); }
    catch (e) { setNotice({ tone: "danger", text: e instanceof Error ? e.message : "Falha ao remover" }); }
  }
  async function updateAssignment(id: number, patch: Record<string, unknown>) {
    try { await api(`/api/lesson-plans?id=${id}`, { method: "PATCH", json: patch }); await plans.reload(); }
    catch (e) { setNotice({ tone: "danger", text: e instanceof Error ? e.message : "Falha ao atualizar" }); }
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-brand-600">Cadastro</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-900">Professores</h1>
          <p className="mt-1 text-sm text-ink-500">
            Profissionais, disponibilidade por turno/horário, carga horária e portal individual.
          </p>
        </div>
        <Button onClick={openCreate}>+ Novo professor</Button>
      </header>

      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

      <Card bodyClassName="p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-100 px-5 py-3">
          <Input placeholder="Buscar por nome ou e-mail..." value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-xs" />
          <p className="text-xs text-ink-500">{list.length} professor{list.length === 1 ? "" : "es"}</p>
        </div>

        {teachers.loading ? (
          <div className="flex items-center gap-2 px-5 py-10 text-sm text-ink-500"><Spinner /> Carregando...</div>
        ) : !list.length ? (
          <div className="p-5"><EmptyState title="Nenhum professor cadastrado" action={<Button size="sm" onClick={openCreate}>Cadastrar professor</Button>} /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-ink-100 text-left text-xs uppercase tracking-wide text-ink-400">
                  <th className="px-5 py-2.5 font-medium">Professor</th>
                  <th className="px-3 py-2.5 font-medium">Contato</th>
                  <th className="px-3 py-2.5 font-medium">Carga</th>
                  <th className="px-3 py-2.5 font-medium">Aulas semanais</th>
                  <th className="px-3 py-2.5 font-medium">Disponibilidade</th>
                  <th className="px-5 py-2.5 text-right font-medium">Ações</th>
                </tr>
              </thead>
              <tbody>
                {list.map((t) => {
                  const weekly = weeklyByTeacher.get(t.id) ?? 0;
                  return (
                    <tr key={t.id} className="border-b border-ink-100 last:border-0 hover:bg-ink-50/60">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold text-white" style={{ backgroundColor: t.color }}>
                            {t.name.split(" ").slice(0, 2).map((p) => p[0]).join("").toUpperCase()}
                          </span>
                          <div>
                            <p className="font-medium text-ink-900">{t.name}</p>
                            <p className="text-xs text-ink-400">{sites.data?.sites.find((s) => s.id === t.siteId)?.name ?? "Sem sede"}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-xs text-ink-600"><p>{t.email ?? "—"}</p><p className="text-ink-400">{t.whatsapp ?? "—"}</p></td>
                      <td className="px-3 py-3 text-xs text-ink-600">máx. {t.maxHoursPerDay}/dia<br /><span className="text-ink-400">{t.maxHoursPerWeek}/semana</span></td>
                      <td className="px-3 py-3">
                        <Badge tone={weekly > t.maxHoursPerWeek ? "danger" : weekly > 0 ? "info" : "neutral"}>{weekly} aulas</Badge>
                        {weekly > t.maxHoursPerWeek && <p className="mt-1 text-[11px] text-red-600">acima do limite</p>}
                      </td>
                      <td className="px-3 py-3">
                        {t.availabilityUpdatedAt ? <Badge tone="success">Informada</Badge> : <Badge tone="warning">Pendente</Badge>}
                        {t.availabilityUpdatedAt && <p className="mt-1 text-[11px] text-ink-400">{new Date(t.availabilityUpdatedAt).toLocaleDateString("pt-BR")}</p>}
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <Button size="sm" variant="outline" onClick={() => openAvailability(t)}>Disponibilidade</Button>
                          <Button size="sm" variant="outline" onClick={() => setAssignTeacher(t)}>Disciplinas</Button>
                          <Button size="sm" variant="ghost" onClick={() => copyLink(t)}>{copied === t.id ? "Copiado!" : "Link"}</Button>
                          <Button size="sm" variant="ghost" onClick={() => openEdit(t)}>Editar</Button>
                          <Button size="sm" variant="danger" onClick={() => remove(t)}>Excluir</Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title={form.id ? "Editar professor" : "Novo professor"}
        footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancelar</Button><Button loading={saving} onClick={save}>Salvar</Button></>}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nome completo" className="sm:col-span-2"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="E-mail"><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          <Field label="WhatsApp"><Input value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} placeholder="(11) 98765-4321" /></Field>
          <Field label="Sede / unidade">
            <Select value={form.siteId} onChange={(e) => setForm({ ...form, siteId: e.target.value })}>
              <option value="">Selecione</option>
              {(sites.data?.sites ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </Field>
          <Field label="Cor"><input type="color" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} className="h-9 w-full cursor-pointer rounded-lg border border-ink-200 bg-white p-1" /></Field>
          <Field label="Máximo de aulas por dia"><Input type="number" min={1} max={12} value={form.maxHoursPerDay} onChange={(e) => setForm({ ...form, maxHoursPerDay: Number(e.target.value) })} /></Field>
          <Field label="Máximo de aulas por semana"><Input type="number" min={1} max={40} value={form.maxHoursPerWeek} onChange={(e) => setForm({ ...form, maxHoursPerWeek: Number(e.target.value) })} /></Field>
        </div>
      </Modal>

      <Modal open={!!availTeacher} onClose={() => setAvailTeacher(null)} title={`Disponibilidade — ${availTeacher?.name ?? ""}`}
        description="Marque os horários em que o professor PODE dar aula (ex.: se chega na 2ª aula, desmarque a 1ª). O gerador não alocará aulas nos horários desmarcados."
        wide
        footer={<><Button variant="ghost" onClick={() => setAvailTeacher(null)}>Cancelar</Button><Button loading={availSaving} onClick={saveAvailability}>Salvar disponibilidade</Button></>}>
        {availLoading ? (
          <div className="flex items-center gap-2 py-8 text-sm text-ink-500"><Spinner /> Carregando...</div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-ink-600">Turno:</span>
              <Select className="w-48" value={availShiftId} onChange={(e) => setAvailShiftId(e.target.value)}>
                {(shifts.data ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
              <span className="text-[11px] text-ink-400">Clique para alternar disponível/indisponível. Verde = pode dar aula.</span>
            </div>
            {!activeShift ? (
              <Notice tone="warning">Nenhum turno cadastrado.</Notice>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr>
                      <th className="border-b border-ink-100 bg-ink-50 px-2 py-1.5 text-left text-xs font-medium text-ink-500">Aula</th>
                      {[2, 3, 4, 5, 6].map((d) => (
                        <th key={d} className="border-b border-l border-ink-100 bg-ink-50 px-2 py-1.5 text-center text-xs font-medium text-ink-600">
                          {WEEKDAY_SHORT[d]}
                          <div className="mt-0.5 flex justify-center gap-1">
                            <button className="rounded px-1 text-[10px] text-brand-700 hover:bg-brand-50" onClick={() => {
                              const g = { ...availGrid }; for (const p of activeShift.periods) if (!p.isBreak) g[`${d}|${p.id}`] = true; setAvailGrid(g);
                            }}>todos</button>
                            <button className="rounded px-1 text-[10px] text-ink-400 hover:bg-ink-100" onClick={() => {
                              const g = { ...availGrid }; for (const p of activeShift.periods) if (!p.isBreak) g[`${d}|${p.id}`] = false; setAvailGrid(g);
                            }}>nenhum</button>
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {activeShift.periods.map((p) => (
                      <tr key={p.id}>
                        <td className="border-b border-ink-100 px-2 py-1 text-xs">
                          <div className="font-medium text-ink-700">{p.isBreak ? "Intervalo" : `${p.periodIndex}ª`}</div>
                          <div className="text-[11px] text-ink-400">{p.startTime}–{p.endTime}</div>
                        </td>
                        {[2, 3, 4, 5, 6].map((d) => {
                          if (p.isBreak) return <td key={d} className="border-b border-l border-ink-100 bg-amber-50/40 p-1"><div className="h-8 rounded bg-amber-50" /></td>;
                          const k = `${d}|${p.id}`;
                          const on = availGrid[k] !== false;
                          return (
                            <td key={d} className="border-b border-l border-ink-100 p-1">
                              <button onClick={() => setAvailGrid({ ...availGrid, [k]: !on })}
                                className={`h-8 w-full rounded text-[11px] font-medium transition-colors ${on ? "bg-brand-600 text-white hover:bg-brand-700" : "bg-red-50 text-red-500 hover:bg-red-100"}`}>
                                {on ? "disponível" : "bloqueado"}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal open={!!assignTeacher} onClose={() => setAssignTeacher(null)} wide
        title={`Disciplinas e carga — ${assignTeacher?.name ?? ""}`}
        description="Defina quais disciplinas/turmas este professor leciona. O sistema soma automaticamente a carga semanal e calcula a HAF."
        footer={<Button variant="ghost" onClick={() => setAssignTeacher(null)}>Fechar</Button>}>
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 rounded-lg bg-ink-50 px-3 py-2 text-sm">
            <span className="font-medium text-ink-800">Carga semanal atribuída:</span>
            <Badge tone={teacherTotal > (assignTeacher?.maxHoursPerWeek ?? 99) ? "danger" : "brand"}>{teacherTotal} aulas</Badge>
            <span className="text-ink-400">· limite {assignTeacher?.maxHoursPerWeek}/semana</span>
            {teacherTotal > (assignTeacher?.maxHoursPerWeek ?? 99) && <span className="text-xs text-red-600">Ajuste a carga ou o limite para evitar erro na geração.</span>}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-ink-100 text-left text-xs uppercase tracking-wide text-ink-400">
                <th className="px-2 py-2 font-medium">Turma</th><th className="px-2 py-2 font-medium">Disciplina</th>
                <th className="px-2 py-2 font-medium">Aulas/sem</th><th className="px-2 py-2 font-medium">Máx/dia</th>
                <th className="px-2 py-2 font-medium">Geminadas (vezes)</th><th className="px-2 py-2 font-medium">Dia geminação</th>
                <th className="px-2 py-2 font-medium">Assíncrona</th><th className="px-2 py-2"></th>
              </tr></thead>
              <tbody>
                {teacherPlans.length === 0 ? (
                  <tr><td colSpan={8} className="px-2 py-6 text-center text-xs text-ink-400">Nenhuma disciplina atribuída ainda.</td></tr>
                ) : teacherPlans.map((p) => (
                  <tr key={p.id} className="border-b border-ink-100 last:border-0">
                    <td className="px-2 py-1.5 text-ink-700">{p.className}</td>
                    <td className="px-2 py-1.5 font-medium text-ink-900">{p.subjectName}</td>
                    <td className="px-2 py-1.5"><input type="number" min={1} className="w-14 rounded border border-ink-200 px-2 py-1 text-xs" value={p.periodsPerWeek} onChange={(e) => updateAssignment(p.id, { periodsPerWeek: Number(e.target.value) || 1 })} /></td>
                    <td className="px-2 py-1.5"><input type="number" min={1} max={6} className="w-14 rounded border border-ink-200 px-2 py-1 text-xs" value={p.maxPerDay ?? 2} onChange={(e) => updateAssignment(p.id, { maxPerDay: Number(e.target.value) || 2 })} /></td>
                    <td className="px-2 py-1.5"><input type="number" min={0} max={5} className="w-14 rounded border border-ink-200 px-2 py-1 text-xs" value={p.doubleCount ?? 0} disabled={p.isAsync}
                      onChange={(e) => { const v = Number(e.target.value) || 0; updateAssignment(p.id, { doubleCount: v, preferDouble: v > 0 }); }} /></td>
                    <td className="px-2 py-1.5">
                      <select className="rounded border border-ink-200 px-1 py-1 text-xs" value={p.doubleWeekday ?? ""} disabled={p.isAsync || (p.doubleCount ?? 0) === 0}
                        onChange={(e) => updateAssignment(p.id, { doubleWeekday: e.target.value ? Number(e.target.value) : null })}>
                        <option value="">Qualquer</option>
                        <option value="2">Seg</option><option value="3">Ter</option><option value="4">Qua</option><option value="5">Qui</option><option value="6">Sex</option>
                      </select>
                    </td>
                    <td className="px-2 py-1.5"><input type="checkbox" checked={p.isAsync} onChange={(e) => updateAssignment(p.id, { isAsync: e.target.checked })} /></td>
                    <td className="px-2 py-1.5 text-right"><button className="text-xs text-red-600 hover:underline" onClick={() => removeAssignment(p.id)}>remover</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rounded-lg border border-dashed border-ink-200 p-3">
            <p className="mb-2 text-xs font-semibold text-ink-700">Adicionar disciplina</p>
            <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
              <Select className="lg:col-span-2" value={assignDraft.classId} onChange={(e) => setAssignDraft({ ...assignDraft, classId: e.target.value })}>
                <option value="">Turma</option>
                {(classes.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
              <Select className="lg:col-span-2" value={assignDraft.subjectId} onChange={(e) => setAssignDraft({ ...assignDraft, subjectId: e.target.value })}>
                <option value="">Disciplina</option>
                {(subjects.data ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
              <Input type="number" min={1} placeholder="Aulas/sem" value={assignDraft.periodsPerWeek} onChange={(e) => setAssignDraft({ ...assignDraft, periodsPerWeek: e.target.value })} />
              <Input type="number" min={1} max={6} placeholder="Máx/dia" value={assignDraft.maxPerDay} onChange={(e) => setAssignDraft({ ...assignDraft, maxPerDay: e.target.value })} />
            </div>
            <div className="mt-2 flex flex-wrap items-end gap-3">
              <Field label="Geminadas (vezes)"><Input type="number" min={0} max={5} className="w-24" value={assignDraft.doubleCount} disabled={assignDraft.isAsync}
                onChange={(e) => setAssignDraft({ ...assignDraft, doubleCount: e.target.value, preferDouble: Number(e.target.value) > 0 })} /></Field>
              <Field label="Dia da geminação">
                <Select className="w-36" value={assignDraft.doubleWeekday} disabled={assignDraft.isAsync || Number(assignDraft.doubleCount||0)===0}
                  onChange={(e) => setAssignDraft({ ...assignDraft, doubleWeekday: e.target.value })}>
                  <option value="">Qualquer dia</option>
                  <option value="2">Segunda</option><option value="3">Terça</option><option value="4">Quarta</option><option value="5">Quinta</option><option value="6">Sexta</option>
                </Select>
              </Field>
              <label className="mb-2 inline-flex items-center gap-2 text-xs text-ink-700"><input type="checkbox" checked={assignDraft.isAsync} onChange={(e) => setAssignDraft({ ...assignDraft, isAsync: e.target.checked })} /> Assíncrona (online)</label>
              <div className="mb-1 ml-auto"><Button size="sm" loading={assignSaving} onClick={addAssignment}>Adicionar</Button></div>
            </div>
            <p className="mt-1 text-[11px] text-ink-400">Geminada = duas aulas seguidas. Informe quantas vezes por semana e, se necessário, o dia preferencial.</p>
          </div>
        </div>
      </Modal>
    </div>
  );
}
