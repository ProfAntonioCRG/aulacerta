"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { BrandLogo } from "@/components/Brand";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Notice,
  Spinner,
  Stat,
  cx,
} from "@/components/ui";
import { api, formatDateTime, useFetch } from "@/lib/client";

type School = {
  id: number;
  name: string;
  year: string;
  weekdays: number[];
  counts: {
    teachers: number;
    classes: number;
    subjects: number;
    rooms: number;
    lessonPlans: number;
    timetables: number;
  };
};

type TimetableRow = {
  id: number;
  name: string;
  status: "rascunho" | "aprovada" | "arquivada";
  score: number;
  slotCount: number;
  generatedAt: string;
  approvedAt: string | null;
};

type ShiftRow = { id: number; name: string; periods: unknown[] };

export default function DashboardPage() {
  const router = useRouter();
  const school = useFetch<School>("/api/school");
  const timetables = useFetch<TimetableRow[]>("/api/timetables");
  const shifts = useFetch<ShiftRow[]>("/api/shifts");
  const [seeding, setSeeding] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "warning" | "danger"; text: string } | null>(null);

  const data = school.data;
  const [deleting, setDeleting] = useState<number | null>(null);

  const steps = [
    {
      label: "Turnos e horários de aula",
      done: (shifts.data ?? []).some((s) => s.periods.length > 0),
      href: "/configuracao",
    },
    { label: "Professores cadastrados", done: (data?.counts.teachers ?? 0) > 0, href: "/professores" },
    { label: "Turmas cadastradas", done: (data?.counts.classes ?? 0) > 0, href: "/cadastros" },
    { label: "Disciplinas cadastradas", done: (data?.counts.subjects ?? 0) > 0, href: "/cadastros" },
    { label: "Salas cadastradas", done: (data?.counts.rooms ?? 0) > 0, href: "/cadastros" },
    { label: "Plano de aulas preenchido", done: (data?.counts.lessonPlans ?? 0) > 0, href: "/aulas" },
  ];
  const doneCount = steps.filter((s) => s.done).length;

  async function runSeed(force: boolean) {
    setSeeding(true);
    setNotice(null);
    try {
      const res = await api<{ ok: boolean; skipped?: boolean; reason?: string }>(
        `/api/seed${force ? "?force=1" : ""}`,
        { method: "POST" },
      );
      setNotice(
        res.skipped
          ? { tone: "warning", text: `Dados de exemplo não carregados: ${res.reason}.` }
          : { tone: "success", text: "Dados de exemplo carregados com sucesso." },
      );
      router.refresh();
      await Promise.all([school.reload(), shifts.reload(), timetables.reload()]);
    } catch (error) {
      setNotice({
        tone: "danger",
        text: error instanceof Error ? error.message : "Falha ao carregar exemplo",
      });
    } finally {
      setSeeding(false);
    }
  }

  async function removeTimetable(id: number) {
    setDeleting(id);
    try {
      await api(`/api/timetables?id=${id}`, { method: "DELETE" });
      await timetables.reload();
    } catch (error) {
      setNotice({ tone: "danger", text: error instanceof Error ? error.message : "Falha ao excluir" });
    } finally {
      setDeleting(null);
    }
  }

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(t);
  }, [notice]);

  if (school.loading) {
    return (
      <div className="flex items-center gap-2 py-20 text-sm text-ink-500">
        <Spinner /> Carregando painel...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section aria-label="Bem-vindo ao AulaCerta" className="relative flex flex-wrap items-center justify-between gap-5 overflow-hidden rounded-2xl border border-[#1c3b5f] bg-[#071a33] px-6 py-5 sm:px-8">
        <div className="relative z-10 max-w-xl py-2">
          <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#a7db8b]">AulaCerta · Planejamento escolar</p>
          <h2 className="mt-2 text-xl font-semibold tracking-tight text-white sm:text-2xl">Organize suas aulas, com certeza!</h2>
          <p className="mt-2 max-w-lg text-xs leading-relaxed text-slate-400">Professores, turmas e horários em sintonia. Mais tempo para ensinar, menos tempo para organizar.</p>
          <Link href="/projeto" className="mt-4 inline-flex items-center gap-2 text-xs font-medium text-[#a7db8b] hover:text-white">Conheça o projeto e leve para o GitHub <span aria-hidden="true">↗</span></Link>
        </div>
        <BrandLogo className="hidden w-56 rounded-xl xl:block" />
      </section>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-brand-600">
            Painel administrativo
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-900">
            {data?.name ?? "Sua escola"}
          </h1>
          <p className="mt-1 text-sm text-ink-500">
            Ano letivo {data?.year ?? "—"} ·{" "}
            {(data?.weekdays ?? []).length > 0
              ? `${(data?.weekdays ?? []).length} dias letivos por semana`
              : "dias letivos não configurados"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" loading={seeding} onClick={() => runSeed(false)}>
            Carregar dados de exemplo
          </Button>
          <Link href="/gerar">
            <Button>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M13 2 3 14h7l-1 8 10-12h-7l1-8z" strokeLinejoin="round" />
              </svg>
              Gerar grade de horários
            </Button>
          </Link>
        </div>
      </header>

      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Professores" value={data?.counts.teachers ?? 0} />
        <Stat label="Turmas" value={data?.counts.classes ?? 0} />
        <Stat label="Disciplinas" value={data?.counts.subjects ?? 0} />
        <Stat label="Salas" value={data?.counts.rooms ?? 0} />
        <Stat label="Aulas semanais" value={data?.counts.lessonPlans ?? 0} tone="brand" />
        <Stat label="Grades geradas" value={data?.counts.timetables ?? 0} tone="accent" />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card
          title="Checklist de configuração"
          subtitle={`${doneCount} de ${steps.length} etapas concluídas`}
          className="lg:col-span-1"
        >
          <ul className="space-y-2">
            {steps.map((step) => (
              <li key={step.label}>
                <Link
                  href={step.href}
                  className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm transition-colors hover:bg-ink-50"
                >
                  <span
                    className={cx(
                      "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px]",
                      step.done
                        ? "border-emerald-500 bg-emerald-500 text-white"
                        : "border-ink-300 bg-white text-transparent",
                    )}
                  >
                    ✓
                  </span>
                  <span className={step.done ? "text-ink-500 line-through" : "text-ink-700"}>
                    {step.label}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-ink-100">
            <div
              className="h-full rounded-full bg-brand-500 transition-all"
              style={{ width: `${(doneCount / steps.length) * 100}%` }}
            />
          </div>
        </Card>

        <Card
          title="Grades de horário"
          subtitle="Histórico de gerações, aprovações e envios"
          className="lg:col-span-2"
          actions={
            <Link href="/gerar">
              <Button size="sm" variant="outline">
                Nova grade
              </Button>
            </Link>
          }
          bodyClassName="p-0"
        >
          {timetables.loading ? (
            <div className="flex items-center gap-2 px-5 py-10 text-sm text-ink-500">
              <Spinner /> Carregando grades...
            </div>
          ) : !timetables.data?.length ? (
            <div className="p-5">
              <EmptyState
                title="Nenhuma grade gerada ainda"
                description="Preencha os cadastros e o plano de aulas, depois clique em “Gerar grade”. O motor cruza disponibilidade, salas e restrições automaticamente."
                action={
                  <Link href="/gerar">
                    <Button size="sm">Gerar primeira grade</Button>
                  </Link>
                }
              />
            </div>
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
                {timetables.data.map((tt) => (
                  <tr key={tt.id} className="border-b border-ink-100 last:border-0 hover:bg-ink-50/60">
                    <td className="px-5 py-3">
                      <Link href={`/grade/${tt.id}`} className="font-medium text-ink-900 hover:text-brand-700">
                        {tt.name}
                      </Link>
                    </td>
                    <td className="px-3 py-3">
                      <Badge
                        tone={
                          tt.status === "aprovada"
                            ? "success"
                            : tt.status === "arquivada"
                              ? "neutral"
                              : "warning"
                        }
                      >
                        {tt.status === "aprovada"
                          ? "Aprovada"
                          : tt.status === "arquivada"
                            ? "Arquivada"
                            : "Rascunho"}
                      </Badge>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-16 overflow-hidden rounded-full bg-ink-100">
                          <div
                            className={cx(
                              "h-full rounded-full",
                              tt.score >= 80 ? "bg-emerald-500" : tt.score >= 55 ? "bg-amber-500" : "bg-red-500",
                            )}
                            style={{ width: `${Math.max(3, tt.score)}%` }}
                          />
                        </div>
                        <span className="text-xs tabular-nums text-ink-500">{tt.score}/100</span>
                      </div>
                    </td>
                    <td className="px-3 py-3 tabular-nums text-ink-600">{tt.slotCount}</td>
                    <td className="px-3 py-3 text-xs text-ink-500">{formatDateTime(tt.generatedAt)}</td>
                    <td className="px-5 py-3">
                      <div className="flex justify-end gap-1.5">
                        <Link href={`/grade/${tt.id}`}>
                          <Button size="sm" variant="outline">
                            Abrir
                          </Button>
                        </Link>
                        <a href={`/api/timetables/${tt.id}/pdf`} target="_blank" rel="noreferrer">
                          <Button size="sm" variant="ghost">
                            PDF
                          </Button>
                        </a>
                        <Button
                          size="sm"
                          variant="danger"
                          loading={deleting === tt.id}
                          onClick={() => removeTimetable(tt.id)}
                        >
                          Excluir
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {[
          {
            href: "/professores",
            title: "Portal de disponibilidade",
            text: "Cada professor recebe um link para marcar os horários em que pode dar aula — sem login.",
          },
          {
            href: "/configuracao",
            title: "Pesos de otimização",
            text: "Configure a prioridade de janelas, aulas geminadas, disciplinas pesadas e deslocamento entre sedes.",
          },
          {
            href: "/grade",
            title: "Aprovação e envio",
            text: "Aprove a grade, exporte em PDF e envie por e-mail ou WhatsApp para toda a equipe.",
            external: false,
          },
        ].map((item) => (
          <Link key={item.title} href={item.href === "/grade" ? "/gerar" : item.href}>
            <Card className="h-full transition-shadow hover:shadow-md">
              <p className="text-sm font-semibold text-ink-900">{item.title}</p>
              <p className="mt-1 text-xs leading-relaxed text-ink-500">{item.text}</p>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
