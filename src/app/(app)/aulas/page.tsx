"use client";

import { useMemo, useState } from "react";

import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Notice,
  Select,
  Spinner,
} from "@/components/ui";
import { api, useFetch } from "@/lib/client";

type ClassRow = { id: number; name: string; shiftId: number | null; shiftName: string | null };
type SubjectRow = { id: number; name: string; color: string };
type TeacherRow = { id: number; name: string; color: string };
type RoomRow = { id: number; name: string; roomType: string };
type ShiftRow = {
  id: number;
  name: string;
  periods: { id: number; periodIndex: number; isBreak: boolean; startTime: string; endTime: string }[];
};
type PlanRow = {
  id: number;
  classId: number;
  className: string;
  subjectId: number;
  subjectName: string;
  subjectColor: string;
  teacherId: number | null;
  teacherName: string | null;
  roomId: number | null;
  roomName: string | null;
  periodsPerWeek: number;
  maxPerDay: number;
  preferDouble: boolean;
  doubleCount: number; doubleWeekday: number | null; isAsync: boolean;
  locked: boolean;
};

export default function LessonPlansPage() {
  const classes = useFetch<ClassRow[]>("/api/classes");
  const subjects = useFetch<SubjectRow[]>("/api/subjects");
  const teachers = useFetch<TeacherRow[]>("/api/teachers");
  const rooms = useFetch<RoomRow[]>("/api/rooms");
  const shifts = useFetch<ShiftRow[]>("/api/shifts");
  const plans = useFetch<PlanRow[]>("/api/lesson-plans");

  const [classId, setClassId] = useState<string>("");
  const [notice, setNotice] = useState<{ tone: "success" | "danger" | "warning"; text: string } | null>(null);
  const [draft, setDraft] = useState({ subjectId: "", teacherId: "", roomId: "", periodsPerWeek: "2", maxPerDay: "2", preferDouble: false, doubleCount: "0", doubleWeekday: "", isAsync: false });
  const [saving, setSaving] = useState(false);

  const activeClassId = classId || (classes.data?.[0]?.id ? String(classes.data[0].id) : "");

  const rows = useMemo(
    () => (plans.data ?? []).filter((p) => String(p.classId) === activeClassId),
    [plans.data, activeClassId],
  );

  const activeClass = classes.data?.find((c) => String(c.id) === activeClassId);
  const shift = shifts.data?.find((s) => s.id === activeClass?.shiftId);
  const teachablePeriods = (shift?.periods ?? []).filter((p) => !p.isBreak).length;
  const capacity = teachablePeriods * 5;
  const total = rows.reduce((acc, r) => acc + r.periodsPerWeek, 0);

  async function addPlan() {
    if (!activeClassId || !draft.subjectId) {
      setNotice({ tone: "danger", text: "Selecione a turma e a disciplina." });
      return;
    }
    setSaving(true);
    try {
      await api("/api/lesson-plans", {
        method: "POST",
        json: {
          classId: Number(activeClassId),
          subjectId: Number(draft.subjectId),
          teacherId: draft.teacherId ? Number(draft.teacherId) : null,
          roomId: draft.roomId ? Number(draft.roomId) : null,
          periodsPerWeek: Number(draft.periodsPerWeek || 2),
          maxPerDay: Number(draft.maxPerDay || 2),
          preferDouble: draft.preferDouble || Number(draft.doubleCount || 0) > 0,
          doubleCount: Number(draft.doubleCount || 0),
          doubleWeekday: draft.doubleWeekday ? Number(draft.doubleWeekday) : null,
          isAsync: draft.isAsync,
        },
      });
      setDraft({ subjectId: "", teacherId: "", roomId: "", periodsPerWeek: "2", maxPerDay: "2", preferDouble: false, doubleCount: "0", doubleWeekday: "", isAsync: false });
      await plans.reload();
      setNotice({ tone: "success", text: "Aula adicionada ao plano da turma." });
    } catch (error) {
      setNotice({ tone: "danger", text: error instanceof Error ? error.message : "Falha ao salvar" });
    } finally {
      setSaving(false);
    }
  }

  async function updatePlan(id: number, patch: Record<string, unknown>) {
    try {
      await api(`/api/lesson-plans?id=${id}`, { method: "PATCH", json: patch });
      await plans.reload();
    } catch (error) {
      setNotice({ tone: "danger", text: error instanceof Error ? error.message : "Falha ao atualizar" });
    }
  }

  async function removePlan(row: PlanRow) {
    if (!confirm(`Remover ${row.subjectName} da turma ${row.className}?`)) return;
    try {
      await api(`/api/lesson-plans?id=${row.id}`, { method: "DELETE" });
      await plans.reload();
      setNotice({ tone: "success", text: "Aula removida." });
    } catch (error) {
      setNotice({ tone: "danger", text: error instanceof Error ? error.message : "Falha ao remover" });
    }
  }

  if (classes.loading) {
    return (
      <div className="flex items-center gap-2 py-20 text-sm text-ink-500">
        <Spinner /> Carregando plano de aulas...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-brand-600">Planejamento</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-900">Plano de aulas</h1>
          <p className="mt-1 text-sm text-ink-500">
            Defina, para cada turma, a disciplina, o professor e a carga horária semanal.
          </p>
        </div>
        <Field label="Turma" className="w-56">
          <Select value={activeClassId} onChange={(e) => setClassId(e.target.value)}>
            {(classes.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.shiftName ? ` · ${c.shiftName}` : ""}
              </option>
            ))}
          </Select>
        </Field>
      </header>

      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

      {!classes.data?.length ? (
        <Card>
          <EmptyState
            title="Cadastre as turmas primeiro"
            description="O plano de aulas é organizado por turma. Cadastre turnos, turmas, disciplinas, salas e professores antes de planejar as aulas."
          />
        </Card>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Card bodyClassName="py-3">
              <p className="text-[11px] uppercase tracking-wide text-ink-400">Aulas semanais planejadas</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-ink-900">{total}</p>
            </Card>
            <Card bodyClassName="py-3">
              <p className="text-[11px] uppercase tracking-wide text-ink-400">Capacidade da turma</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-ink-900">
                {teachablePeriods} × 5 = {capacity}
              </p>
              <p className="text-[11px] text-ink-400">períodos letivos por semana</p>
            </Card>
            <Card bodyClassName="py-3">
              <p className="text-[11px] uppercase tracking-wide text-ink-400">Ocupação</p>
              <p
                className={`mt-1 text-2xl font-semibold tabular-nums ${
                  total > capacity ? "text-red-600" : "text-brand-600"
                }`}
              >
                {capacity ? Math.round((total / capacity) * 100) : 0}%
              </p>
              {total > capacity && (
                <p className="text-[11px] text-red-600">
                  Carga maior que a capacidade semanal — reduza aulas ou aumente os períodos.
                </p>
              )}
            </Card>
          </div>

          <Card
            title={`Aulas da turma ${activeClass?.name ?? ""}`}
            subtitle="Professor, carga semanal e regras de geminação."
            bodyClassName="p-0"
          >
            {!rows.length ? (
              <div className="p-5">
                <EmptyState title="Nenhuma aula planejada para esta turma" description="Use o formulário abaixo para adicionar disciplinas." />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-ink-100 text-left text-xs uppercase tracking-wide text-ink-400">
                      <th className="px-5 py-2.5 font-medium">Disciplina</th>
                      <th className="px-3 py-2.5 font-medium">Professor</th>
                      <th className="px-3 py-2.5 font-medium">Aulas/sem</th>
                      <th className="px-3 py-2.5 font-medium">Máx/dia</th>
                      <th className="px-3 py-2.5 font-medium">Geminadas</th>
                      <th className="px-3 py-2.5 font-medium">Assíncrona</th>
                      <th className="px-5 py-2.5 text-right font-medium">Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.id} className="border-b border-ink-100 last:border-0 hover:bg-ink-50/60">
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-2.5">
                            <span className="h-6 w-1.5 rounded-full" style={{ backgroundColor: row.subjectColor }} />
                            <div>
                              <span className="font-medium text-ink-900">{row.subjectName}</span>
                              {row.isAsync && <span className="ml-1.5 rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700">assíncrona</span>}
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <Select
                            className="py-1.5 text-xs"
                            value={row.teacherId ?? ""}
                            onChange={(e) =>
                              updatePlan(row.id, { teacherId: e.target.value ? Number(e.target.value) : null })
                            }
                          >
                            <option value="">Sem professor</option>
                            {(teachers.data ?? []).map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.name}
                              </option>
                            ))}
                          </Select>
                        </td>
                        <td className="px-3 py-3">
                          <Input type="number" min={1} max={20} className="w-16 py-1.5 text-xs" value={row.periodsPerWeek}
                            onChange={(e) => updatePlan(row.id, { periodsPerWeek: Math.max(1, Number(e.target.value) || 1) })} />
                        </td>
                        <td className="px-3 py-3">
                          <Input type="number" min={1} max={6} className="w-16 py-1.5 text-xs" value={row.maxPerDay ?? 2}
                            onChange={(e) => updatePlan(row.id, { maxPerDay: Math.max(1, Number(e.target.value) || 2) })} />
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-1">
                            <Input type="number" min={0} max={5} className="w-14 py-1 text-xs" value={row.doubleCount ?? (row.preferDouble ? 1 : 0)} disabled={row.isAsync}
                              onChange={(e) => { const v = Number(e.target.value)||0; updatePlan(row.id, { doubleCount: v, preferDouble: v>0 }); }} />
                            <select className="rounded border border-ink-200 px-1 py-1 text-xs" value={row.doubleWeekday ?? ""} disabled={row.isAsync || (row.doubleCount ?? 0)===0}
                              onChange={(e) => updatePlan(row.id, { doubleWeekday: e.target.value ? Number(e.target.value) : null })}>
                              <option value="">-</option><option value="2">Seg</option><option value="3">Ter</option><option value="4">Qua</option><option value="5">Qui</option><option value="6">Sex</option>
                            </select>
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <input type="checkbox" className="h-4 w-4 rounded border-ink-300 text-indigo-600" checked={row.isAsync}
                            onChange={(e) => updatePlan(row.id, { isAsync: e.target.checked })} title="Aula assíncrona (online): aparece só no horário do professor, não na turma" />
                        </td>
                        <td className="px-5 py-3 text-right">
                          <Button size="sm" variant="danger" onClick={() => removePlan(row)}>
                            Remover
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card title="Adicionar aula" subtitle="Nova disciplina no plano da turma selecionada.">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
              <Field label="Disciplina" className="lg:col-span-2">
                <Select value={draft.subjectId} onChange={(e) => setDraft({ ...draft, subjectId: e.target.value })}>
                  <option value="">Selecione</option>
                  {(subjects.data ?? []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Professor" className="lg:col-span-2">
                <Select value={draft.teacherId} onChange={(e) => setDraft({ ...draft, teacherId: e.target.value })}>
                  <option value="">Definir depois</option>
                  {(teachers.data ?? []).map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Aulas/semana">
                <Input type="number" min={1} max={20} value={draft.periodsPerWeek} onChange={(e) => setDraft({ ...draft, periodsPerWeek: e.target.value })} />
              </Field>
              <Field label="Máx. por dia" hint="Limite desta disciplina no mesmo dia">
                <Input type="number" min={1} max={6} value={draft.maxPerDay} onChange={(e) => setDraft({ ...draft, maxPerDay: e.target.value })} />
              </Field>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <span className="text-sm text-ink-700">Geminadas:</span>
                <Input type="number" min={0} max={5} className="w-20" value={draft.doubleCount} disabled={draft.isAsync}
                  onChange={(e) => setDraft({ ...draft, doubleCount: e.target.value, preferDouble: Number(e.target.value)>0 })} />
                <span className="text-xs text-ink-500">vezes</span>
                <Select className="w-32" value={draft.doubleWeekday} disabled={draft.isAsync || Number(draft.doubleCount||0)===0}
                  onChange={(e) => setDraft({ ...draft, doubleWeekday: e.target.value })}>
                  <option value="">Qualquer dia</option><option value="2">Seg</option><option value="3">Ter</option><option value="4">Qua</option><option value="5">Qui</option><option value="6">Sex</option>
                </Select>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-ink-700">
                <input type="checkbox" className="h-4 w-4 rounded border-ink-300 text-indigo-600" checked={draft.isAsync}
                  onChange={(e) => setDraft({ ...draft, isAsync: e.target.checked, preferDouble: false, doubleCount: "0" })} />
                Assíncrona (online) — só aparece no horário do professor
              </label>
              <div className="ml-auto"><Button loading={saving} onClick={addPlan}>Adicionar aula</Button></div>
            </div>
            <p className="mt-2 text-[11px] text-ink-400">Dica: aulas assíncronas contam na carga do professor e no cálculo da HAF, mas não ocupam a sala nem aparecem no horário da turma.</p>
          </Card>

          <Card title="Visão geral por turma" bodyClassName="p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-ink-100 text-left text-xs uppercase tracking-wide text-ink-400">
                  <th className="px-5 py-2.5 font-medium">Turma</th>
                  <th className="px-3 py-2.5 font-medium">Turno</th>
                  <th className="px-3 py-2.5 font-medium">Disciplinas</th>
                  <th className="px-3 py-2.5 font-medium">Aulas/semana</th>
                  <th className="px-5 py-2.5 font-medium">Situação</th>
                </tr>
              </thead>
              <tbody>
                {(classes.data ?? []).map((c) => {
                  const list = (plans.data ?? []).filter((p) => p.classId === c.id);
                  const sum = list.reduce((acc, r) => acc + r.periodsPerWeek, 0);
                  const sh = shifts.data?.find((s) => s.id === c.shiftId);
                  const cap = (sh?.periods ?? []).filter((p) => !p.isBreak).length * 5;
                  const withoutTeacher = list.filter((r) => !r.teacherId).length;
                  return (
                    <tr
                      key={c.id}
                      className="cursor-pointer border-b border-ink-100 last:border-0 hover:bg-ink-50/60"
                      onClick={() => setClassId(String(c.id))}
                    >
                      <td className="px-5 py-3 font-medium text-ink-900">{c.name}</td>
                      <td className="px-3 py-3 text-ink-600">{c.shiftName ?? "—"}</td>
                      <td className="px-3 py-3 tabular-nums text-ink-600">{list.length}</td>
                      <td className="px-3 py-3 tabular-nums text-ink-600">
                        {sum}
                        {cap ? <span className="text-ink-400"> / {cap}</span> : null}
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex flex-wrap gap-1">
                          {!list.length && <Badge tone="warning">sem plano</Badge>}
                          {sum > cap && cap > 0 && <Badge tone="danger">carga excedida</Badge>}
                          {withoutTeacher > 0 && <Badge tone="warning">{withoutTeacher} sem professor</Badge>}
                          {list.length > 0 && sum <= cap && !withoutTeacher && <Badge tone="success">ok</Badge>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
        </>
      )}
    </div>
  );
}
