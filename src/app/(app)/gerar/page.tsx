"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { Badge, Button, Card, Field, Input, Notice, Select, Spinner } from "@/components/ui";
import { api, formatDateTime, useFetch } from "@/lib/client";

type School = {
  name: string;
  year: string;
  weekdays: number[];
  weights: Record<string, number>;
  engine: { restarts: number; iterations: number; seed: number; timeBudgetMs: number };
  counts: {
    teachers: number;
    classes: number;
    subjects: number;
    rooms: number;
    lessonPlans: number;
    timetables: number;
  };
};

type PlanRow = {
  id: number;
  className: string;
  subjectName: string;
  teacherId: number | null;
  teacherName: string | null;
  periodsPerWeek: number;
};

type TeacherRow = { id: number; name: string; maxHoursPerDay: number; maxHoursPerWeek: number };

type TimetableRow = {
  id: number;
  name: string;
  status: string;
  score: number;
  slotCount: number;
  generatedAt: string;
};

type GenerationResult = {
  timetable: { id: number; name: string; score: number };
  result: {
    slots: unknown[];
    unplaced: { lessonPlanId: number; classId: number; subjectId: number; missing: number; reason: string }[];
    stats: {
      totalLessons: number;
      placed: number;
      unplaced: number;
      teacherWindows: number;
      classWindows: number;
      doubles: number;
      siteChanges: number;
      hardConflicts: number;
      iterations: number;
      restarts: number;
      elapsedMs: number;
    };
    score: number;
  };
};

export default function GeneratePage() {
  const school = useFetch<School>("/api/school");
  const plans = useFetch<PlanRow[]>("/api/lesson-plans");
  const teachers = useFetch<TeacherRow[]>("/api/teachers");
  const timetables = useFetch<TimetableRow[]>("/api/timetables");

  const [name, setName] = useState("");
  const [restarts, setRestarts] = useState(3);
  const [iterations, setIterations] = useState(2500);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<GenerationResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const totalLessons = (plans.data ?? []).reduce((acc, p) => acc + p.periodsPerWeek, 0);
  const withoutTeacher = (plans.data ?? []).filter((p) => !p.teacherId);

  const overload = useMemo(() => {
    const load = new Map<number, number>();
    for (const p of plans.data ?? []) {
      if (p.teacherId == null) continue;
      load.set(p.teacherId, (load.get(p.teacherId) ?? 0) + p.periodsPerWeek);
    }
    return (teachers.data ?? [])
      .map((t) => ({ ...t, planned: load.get(t.id) ?? 0 }))
      .filter((t) => t.planned > t.maxHoursPerWeek);
  }, [plans.data, teachers.data]);

  const checks = [
    {
      label: "Turnos e horários configurados",
      ok: (school.data?.weekdays.length ?? 0) > 0,
      detail: `${school.data?.weekdays.length ?? 0} dias letivos`,
    },
    {
      label: "Professores cadastrados",
      ok: (school.data?.counts.teachers ?? 0) > 0,
      detail: `${school.data?.counts.teachers ?? 0} profissionais`,
    },
    {
      label: "Turmas cadastradas",
      ok: (school.data?.counts.classes ?? 0) > 0,
      detail: `${school.data?.counts.classes ?? 0} turmas`,
    },
    {
      label: "Disciplinas cadastradas",
      ok: (school.data?.counts.subjects ?? 0) > 0,
      detail: `${school.data?.counts.subjects ?? 0} disciplinas`,
    },
    {
      label: "Salas cadastradas",
      ok: (school.data?.counts.rooms ?? 0) > 0,
      detail: `${school.data?.counts.rooms ?? 0} espaços`,
    },
    {
      label: "Plano de aulas preenchido",
      ok: totalLessons > 0,
      detail: `${plans.data?.length ?? 0} registros · ${totalLessons} aulas semanais`,
    },
    {
      label: "Todas as aulas com professor definido",
      ok: withoutTeacher.length === 0,
      detail: withoutTeacher.length
        ? `${withoutTeacher.length} aula(s) sem professor`
        : "Todas as aulas têm professor",
      warn: true,
    },
    {
      label: "Carga semanal dos professores dentro do limite",
      ok: overload.length === 0,
      detail: overload.length
        ? overload.map((o) => `${o.name} (${o.planned}/${o.maxHoursPerWeek})`).join(", ")
        : "Nenhum professor sobrecarregado",
      warn: true,
    },
  ];

  const ready = checks.filter((c) => !c.warn).every((c) => c.ok);

  async function generate() {
    setRunning(true);
    setError(null);
    setResult(null);
    try {
      const res = await api<GenerationResult>("/api/timetables", {
        method: "POST",
        json: {
          name: name.trim() || `Grade ${new Date().toLocaleDateString("pt-BR")}`,
          restarts,
          iterations,
          seed: Math.floor(Math.random() * 100000) + 1,
        },
      });
      setResult(res);
      await timetables.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao gerar a grade");
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="space-y-5">
      <header>
        <p className="text-xs font-medium uppercase tracking-wider text-brand-600">Otimização</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-900">Gerar grade de horários</h1>
        <p className="mt-1 text-sm text-ink-500">
          O motor cruza disponibilidade dos professores, salas, turnos e preferências para montar a grade sem
          conflitos.
        </p>
      </header>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Pré-requisitos" subtitle="Verifique os cadastros antes de gerar." className="lg:col-span-2">
          {school.loading ? (
            <div className="flex items-center gap-2 py-6 text-sm text-ink-500">
              <Spinner /> Verificando dados...
            </div>
          ) : (
            <ul className="divide-y divide-ink-100">
              {checks.map((check) => (
                <li key={check.label} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] ${
                        check.ok
                          ? "bg-emerald-500 text-white"
                          : check.warn
                            ? "bg-amber-400 text-ink-900"
                            : "bg-red-500 text-white"
                      }`}
                    >
                      {check.ok ? "✓" : "!"}
                    </span>
                    <span className="text-sm text-ink-700">{check.label}</span>
                  </div>
                  <span className="text-xs text-ink-400">{check.detail}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Parâmetros da geração" subtitle="Quanto maior, melhor a qualidade e maior o tempo.">
          <div className="space-y-3">
            <Field label="Nome da grade">
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={`Grade ${new Date().toLocaleDateString("pt-BR")}`}
              />
            </Field>
            <Field label="Tentativas (reinícios)">
              <Select value={restarts} onChange={(e) => setRestarts(Number(e.target.value))}>
                {[1, 2, 3, 5, 8].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Iterações de refinamento">
              <Select value={iterations} onChange={(e) => setIterations(Number(e.target.value))}>
                {[500, 1000, 2500, 5000, 10000].map((n) => (
                  <option key={n} value={n}>
                    {n.toLocaleString("pt-BR")}
                  </option>
                ))}
              </Select>
            </Field>
            <Button className="w-full" loading={running} disabled={!ready} onClick={generate}>
              {running ? "Gerando grade..." : "Gerar grade agora"}
            </Button>
            {!ready && (
              <p className="text-[11px] text-ink-400">
                Preencha os cadastros obrigatórios para habilitar a geração.
              </p>
            )}
            <Link href="/configuracao" className="block text-center text-xs text-brand-600 hover:underline">
              Ajustar pesos de otimização
            </Link>
          </div>
        </Card>
      </div>

      {error && <Notice tone="danger">{error}</Notice>}

      {result && (
        <Card
          title="Resultado da geração"
          subtitle={`Concluída em ${result.result.stats.elapsedMs} ms · ${result.result.stats.iterations} iterações · ${result.result.stats.restarts} tentativas`}
          actions={
            <Link href={`/grade/${result.timetable.id}`}>
              <Button size="sm">Abrir grade</Button>
            </Link>
          }
        >
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: "Qualidade", value: `${result.result.score}/100`, tone: "brand" },
              { label: "Aulas alocadas", value: `${result.result.stats.placed}/${result.result.stats.totalLessons}` },
              { label: "Conflitos rígidos", value: result.result.stats.hardConflicts, tone: result.result.stats.hardConflicts ? "danger" : undefined },
              { label: "Janelas professor", value: result.result.stats.teacherWindows },
              { label: "Janelas turma", value: result.result.stats.classWindows },
              { label: "Aulas geminadas", value: result.result.stats.doubles },
            ].map((item) => (
              <div key={item.label} className="rounded-lg border border-ink-200 px-3 py-2">
                <p className="text-[11px] uppercase tracking-wide text-ink-400">{item.label}</p>
                <p
                  className={`mt-0.5 text-lg font-semibold tabular-nums ${
                    item.tone === "danger" ? "text-red-600" : item.tone === "brand" ? "text-brand-600" : "text-ink-900"
                  }`}
                >
                  {item.value}
                </p>
              </div>
            ))}
          </div>

          {result.result.unplaced.length > 0 && (
            <div className="mt-4">
              <Notice tone="warning">
                {result.result.unplaced.length} registro(s) não puderam ser alocados por completo. Reveja a
                disponibilidade dos professores ou a carga horária das turmas.
              </Notice>
            </div>
          )}
        </Card>
      )}

      <Card title="Grades anteriores" bodyClassName="p-0">
        {!timetables.data?.length ? (
          <p className="px-5 py-6 text-sm text-ink-500">Nenhuma grade gerada ainda.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-ink-100 text-left text-xs uppercase tracking-wide text-ink-400">
                <th className="px-5 py-2.5 font-medium">Grade</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-3 py-2.5 font-medium">Qualidade</th>
                <th className="px-3 py-2.5 font-medium">Aulas</th>
                <th className="px-3 py-2.5 font-medium">Gerada em</th>
                <th className="px-5 py-2.5 text-right font-medium">Ações</th>
              </tr>
            </thead>
            <tbody>
              {timetables.data.slice(0, 8).map((tt) => (
                <tr key={tt.id} className="border-b border-ink-100 last:border-0 hover:bg-ink-50/60">
                  <td className="px-5 py-3 font-medium text-ink-900">{tt.name}</td>
                  <td className="px-3 py-3">
                    <Badge tone={tt.status === "aprovada" ? "success" : tt.status === "arquivada" ? "neutral" : "warning"}>
                      {tt.status}
                    </Badge>
                  </td>
                  <td className="px-3 py-3 tabular-nums text-ink-600">{tt.score}/100</td>
                  <td className="px-3 py-3 tabular-nums text-ink-600">{tt.slotCount}</td>
                  <td className="px-3 py-3 text-xs text-ink-500">{formatDateTime(tt.generatedAt)}</td>
                  <td className="px-5 py-3 text-right">
                    <Link href={`/grade/${tt.id}`}>
                      <Button size="sm" variant="outline">
                        Abrir
                      </Button>
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
