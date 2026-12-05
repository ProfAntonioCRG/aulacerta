"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { Badge, Button, Card, EmptyState, Field, Notice, Select, Spinner, Tabs } from "@/components/ui";
import { api, formatDateTime } from "@/lib/client";
import { WEEKDAY_SHORT } from "@/lib/types";

type ViewSlot = {
  id: number;
  classId: number | null;
  className: string | null;
  classCode?: string | null;
  teacherId: number | null;
  teacherName: string | null;
  subjectId: number | null;
  subjectName: string | null;
  subjectColor: string | null;
  roomId: number | null;
  roomName: string | null;
  weekday: number;
  periodId: number;
  periodIndex: number;
  groupId: number | null;
  slotKind: "aula" | "haf" | "async";
  label?: string | null;
};

type View = {
  timetable: {
    id: number;
    name: string;
    status: "rascunho" | "aprovada" | "arquivada";
    score: number;
    stats: Record<string, number>;
    generatedAt: string;
    approvedAt: string | null;
  };
  weekdays: number[];
  shifts: {
    id: number;
    name: string;
    color: string;
    periods: { id: number; periodIndex: number; startTime: string; endTime: string; isBreak: boolean }[];
  }[];
  classes: {
    id: number;
    name: string;
    yearLevel: string | null;
    shiftId: number | null;
    shiftName: string | null;
    siteName: string | null;
  }[];
  teachers: {
    id: number;
    name: string;
    color: string;
    email: string | null;
    whatsapp: string | null;
    maxHoursPerDay: number;
    portalToken: string;
  }[];
  slots: ViewSlot[];
  conflicts: { type: string; id: number; weekday: number; periodId: number; detail: string }[];
};

type SendLog = { id: number; channel: string; recipient: string; status: string; createdAt: string; detail: string | null };

export default function TimetablePage() {
  const params = useParams<{ id: string }>();
  const id = params.id;

  const [view, setView] = useState<View | null>(null);
  const [logs, setLogs] = useState<SendLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState("turma");
  const [classId, setClassId] = useState<string>("");
  const [teacherId, setTeacherId] = useState<string>("");
  const [selected, setSelected] = useState<ViewSlot | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "danger" | "warning"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [channel, setChannel] = useState<"email" | "whatsapp">("email");
  const [targets, setTargets] = useState<"teachers" | "custom">("teachers");
  const [customList, setCustomList] = useState("");
  const [message, setMessage] = useState("");
  const [sendResults, setSendResults] = useState<
    { channel: string; recipient: string; status: string; url?: string; detail?: string }[]
  >([]);

  async function fetchAll() {
    const [data, sendInfo] = await Promise.all([
      api<View>(`/api/timetables/${id}`),
      api<{ sendLogs: SendLog[] }>(`/api/timetables/${id}/send`),
    ]);
    return { data, logs: sendInfo.sendLogs };
  }

  function apply(payload: { data: View; logs: SendLog[] }) {
    setView(payload.data);
    setLogs(payload.logs);
    setClassId((prev) => prev || String(payload.data.classes[0]?.id ?? ""));
    setTeacherId((prev) => prev || String(payload.data.teachers[0]?.id ?? ""));
    setError(null);
  }

  async function load() {
    setLoading(true);
    try {
      apply(await fetchAll());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao carregar a grade");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const payload = await fetchAll();
        if (active) apply(payload);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Falha ao carregar a grade");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(t);
  }, [notice]);

  const classSlots = useMemo(() => {
    if (!view) return [];
    return view.slots.filter((s) => s.slotKind === "aula" && String(s.classId) === classId);
  }, [view, classId]);

  const teacherSlots = useMemo(() => {
    if (!view) return [];
    return view.slots.filter((s) => String(s.teacherId) === teacherId);
  }, [view, teacherId]);

  async function setStatus(status: "aprovada" | "rascunho") {
    setBusy(true);
    try {
      await api(`/api/timetables/${id}`, { method: "PATCH", json: { status } });
      await load();
      setNotice({
        tone: "success",
        text: status === "aprovada" ? "Grade aprovada. Agora você pode exportar em PDF e enviar." : "Grade voltou para rascunho.",
      });
    } catch (err) {
      setNotice({ tone: "danger", text: err instanceof Error ? err.message : "Falha ao atualizar status" });
    } finally {
      setBusy(false);
    }
  }

  async function moveSlot(target: { weekday: number; periodIndex: number }) {
    if (!selected) return;
    setBusy(true);
    try {
      await api(`/api/timetables/${id}/move`, {
        method: "POST",
        json: { slotId: selected.id, weekday: target.weekday, periodIndex: target.periodIndex },
      });
      setSelected(null);
      await load();
      setNotice({ tone: "success", text: "Aula movida sem conflitos." });
    } catch (err) {
      setNotice({ tone: "danger", text: err instanceof Error ? err.message : "Não foi possível mover a aula" });
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    setBusy(true);
    try {
      const res = await api<{
        results: { channel: string; recipient: string; status: string; url?: string; detail?: string }[];
        sendLogs: SendLog[];
      }>(`/api/timetables/${id}/send`, {
        method: "POST",
        json: {
          channel,
          targets,
          custom: targets === "custom" ? customList.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean) : [],
          message,
        },
      });
      setSendResults(res.results);
      setLogs(res.sendLogs);
      setNotice({
        tone: "success",
        text: `${res.results.length} envio(s) preparado(s). Abra os links para concluir o disparo.`,
      });
    } catch (err) {
      setNotice({ tone: "danger", text: err instanceof Error ? err.message : "Falha ao enviar" });
    } finally {
      setBusy(false);
    }
  }

  if (loading && !view) {
    return (
      <div className="flex items-center gap-2 py-20 text-sm text-ink-500">
        <Spinner /> Carregando grade...
      </div>
    );
  }

  if (error || !view) {
    return <Notice tone="danger">{error ?? "Grade não encontrada"}</Notice>;
  }

  const activeClass = view.classes.find((c) => String(c.id) === classId);
  const activeTeacher = view.teachers.find((t) => String(t.id) === teacherId);
  const classShift = view.shifts.find((s) => s.id === activeClass?.shiftId);
  const teacherShiftIds = new Set(
    teacherSlots.map((s) => view.classes.find((c) => c.id === s.classId)?.shiftId).filter(Boolean) as number[],
  );
  const teacherShift =
    view.shifts.find((s) => teacherShiftIds.has(s.id)) ?? view.shifts.find((s) => s.id === activeClass?.shiftId);

  const cellMap = (slots: ViewSlot[]) => {
    const map = new Map<string, ViewSlot>();
    for (const s of slots) map.set(`${s.weekday}|${s.periodIndex}`, s);
    return map;
  };

  const approved = view.timetable.status === "aprovada";

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Link href="/" className="text-xs text-ink-400 hover:text-ink-600">
              ← Painel
            </Link>
          </div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-900">{view.timetable.name}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Badge tone={approved ? "success" : view.timetable.status === "arquivada" ? "neutral" : "warning"}>
              {approved ? "Aprovada" : view.timetable.status === "arquivada" ? "Arquivada" : "Rascunho"}
            </Badge>
            <Badge tone="brand">Qualidade {view.timetable.score}/100</Badge>
            <Badge tone="neutral">{view.slots.length} aulas semanais</Badge>
            {view.conflicts.length > 0 ? (
              <Badge tone="danger">{view.conflicts.length} conflitos</Badge>
            ) : (
              <Badge tone="success">Zero conflitos</Badge>
            )}
            <span className="text-xs text-ink-400">
              Gerada em {formatDateTime(view.timetable.generatedAt)}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`/api/timetables/${id}/pdf?type=professor_turma`} target="_blank" rel="noreferrer">
            <Button variant="outline" size="sm">PDF Prof. (turma)</Button>
          </a>
          <a href={`/api/timetables/${id}/pdf?type=professor_disciplina`} target="_blank" rel="noreferrer">
            <Button variant="outline" size="sm">PDF Prof. (disc.+turma)</Button>
          </a>
          <a href={`/api/timetables/${id}/pdf?type=turma_disciplina`} target="_blank" rel="noreferrer">
            <Button variant="outline" size="sm">PDF Turmas (disciplina)</Button>
          </a>
          {approved ? (
            <Button variant="outline" loading={busy} onClick={() => setStatus("rascunho")}>
              Voltar para rascunho
            </Button>
          ) : (
            <Button loading={busy} onClick={() => setStatus("aprovada")}>
              Aprovar grade
            </Button>
          )}
        </div>
      </header>

      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

      <Tabs
        active={tab}
        onChange={setTab}
        tabs={[
          { id: "turma", label: "Por turma" },
          { id: "professor", label: "Por professor" },
          { id: "conflitos", label: "Conflitos", badge: view.conflicts.length },
          { id: "envio", label: "Enviar" },
        ]}
      />

      {(tab === "turma" || tab === "professor") && (
        <Card
          bodyClassName="p-0"
          title={tab === "turma" ? "Grade por turma" : "Grade por professor"}
          subtitle={
            selected
              ? `Aula selecionada: ${selected.subjectName} · clique em um horário vazio para mover`
              : "Clique em uma aula para selecioná-la e depois em um horário vazio da mesma turma para mover."
          }
          actions={
            tab === "turma" ? (
              <Select className="w-56" value={classId} onChange={(e) => setClassId(e.target.value)}>
                {view.classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.shiftName ? ` · ${c.shiftName}` : ""}
                  </option>
                ))}
              </Select>
            ) : (
              <Select className="w-56" value={teacherId} onChange={(e) => setTeacherId(e.target.value)}>
                {view.teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </Select>
            )
          }
        >
          {(() => {
            const slots = tab === "turma" ? classSlots : teacherSlots;
            const shift = tab === "turma" ? classShift : teacherShift;
            if (!shift || !shift.periods.length) {
              return (
                <div className="p-5">
                  <EmptyState
                    title="Sem horários para exibir"
                    description="A turma precisa estar vinculada a um turno com períodos cadastrados."
                  />
                </div>
              );
            }
            const map = cellMap(slots);
            return (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] border-collapse text-sm">
                  <thead>
                    <tr>
                      <th className="w-32 border-b border-ink-100 bg-ink-50 px-3 py-2 text-left text-xs font-medium uppercase tracking-wide text-ink-400">
                        Aula
                      </th>
                      {view.weekdays.map((d) => (
                        <th
                          key={d}
                          className="border-b border-l border-ink-100 bg-ink-50 px-3 py-2 text-center text-xs font-medium uppercase tracking-wide text-ink-500"
                        >
                          {WEEKDAY_SHORT[d] ?? d}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {shift.periods.map((p) => (
                      <tr key={p.id}>
                        <td className="border-b border-ink-100 px-3 py-1.5 align-top">
                          <p className="text-xs font-semibold text-ink-700">
                            {p.isBreak ? "Recreio" : `${p.periodIndex}ª aula`}
                          </p>
                          <p className="text-[11px] text-ink-400">
                            {p.startTime}–{p.endTime}
                          </p>
                        </td>
                        {view.weekdays.map((d) => {
                          const slot = map.get(`${d}|${p.periodIndex}`);
                          const isBreak = p.isBreak;
                          const isSelected = selected?.id === slot?.id;
                          return (
                            <td
                              key={d}
                              className="border-b border-l border-ink-100 p-1 align-top"
                              onClick={() => {
                                if (isBreak) return;
                                if (slot) {
                                  if (slot.slotKind !== "aula") return; // HAF/assíncrona: ajuste manual simplificado
                                  setSelected(isSelected ? null : slot);
                                } else if (selected && tab === "turma") {
                                  void moveSlot({ weekday: d, periodIndex: p.periodIndex });
                                }
                              }}
                            >
                              <div
                                className={`min-h-[52px] rounded-md border-l-[3px] px-2 py-1.5 transition-all ${
                                  isBreak
                                    ? "border-dashed border-ink-200 bg-amber-50/40"
                                    : slot
                                      ? "cursor-pointer bg-white shadow-[0_1px_2px_rgba(15,23,42,0.06)] ring-1 ring-ink-100 hover:ring-brand-400"
                                      : selected && !isBreak
                                        ? "cursor-pointer bg-brand-50/50 ring-1 ring-dashed ring-brand-300"
                                        : "bg-ink-50/40"
                                } ${isSelected ? "ring-2 ring-brand-500" : ""}`}
                                style={slot && !isBreak ? { borderLeftColor: slot.slotKind === "haf" ? "#f59e0b" : slot.slotKind === "async" ? "#6366f1" : (slot.subjectColor ?? "#64748b") } : undefined}
                              >
                                {isBreak ? (
                                  <span className="text-[11px] text-amber-700">intervalo</span>
                                ) : slot ? (
                                  <>
                                    {slot.slotKind === "haf" ? (
                                      <>
                                        <p className="text-xs font-semibold text-amber-700">HAF</p>
                                        <p className="text-[11px] text-amber-600">Hora-atividade</p>
                                      </>
                                    ) : slot.slotKind === "async" ? (
                                      <>
                                        <p className="text-xs font-semibold text-indigo-700">ASSÍNCRONA</p>
                                        <p className="truncate text-[11px] text-indigo-600">{slot.subjectName}</p>
                                        <p className="truncate text-[10px] text-ink-400">{slot.className}</p>
                                      </>
                                    ) : (
                                      <>
                                        <p className="truncate text-xs font-semibold text-ink-900">
                                          {tab === "turma" ? slot.subjectName : (slot.classCode ?? slot.className)}
                                        </p>
                                        <p className="truncate text-[11px] text-ink-500">
                                          {tab === "turma" ? (slot.teacherName ?? "sem professor") : slot.subjectName}
                                        </p>
                                        {slot.roomName && <p className="truncate text-[10px] text-ink-400">{slot.roomName}</p>}
                                      </>
                                    )}
                                  </>
                                ) : (
                                  <span className="text-[11px] text-ink-300">—</span>
                                )}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })()}
        </Card>
      )}

      {tab === "conflitos" && (
        <Card title="Validação de restrições rígidas" subtitle="Professor, turma e sala nunca podem estar em dois lugares ao mesmo tempo.">
          {!view.conflicts.length ? (
            <Notice tone="success">
              Nenhum conflito encontrado. Todas as restrições rígidas foram respeitadas.
            </Notice>
          ) : (
            <ul className="space-y-2">
              {view.conflicts.map((c, i) => (
                <li key={i} className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
                  <span className="font-medium uppercase">[{c.type}]</span>
                  <span>
                    {WEEKDAY_SHORT[c.weekday] ?? c.weekday} · {c.detail}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "Aulas alocadas", value: view.slots.length },
              { label: "Janelas de professor", value: view.timetable.stats?.teacherWindows ?? 0 },
              { label: "Janelas de turma", value: view.timetable.stats?.classWindows ?? 0 },
              { label: "Aulas geminadas", value: view.timetable.stats?.doubles ?? 0 },
            ].map((item) => (
              <div key={item.label} className="rounded-lg border border-ink-200 px-3 py-2">
                <p className="text-[11px] uppercase tracking-wide text-ink-400">{item.label}</p>
                <p className="text-lg font-semibold tabular-nums text-ink-900">{item.value}</p>
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === "envio" && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card
            title="Enviar grade aprovada"
            subtitle="Exporte o PDF e distribua por e-mail ou WhatsApp."
            actions={
              <div className="flex flex-wrap gap-1.5">
                <a href={`/api/timetables/${id}/pdf?type=professor_turma`} target="_blank" rel="noreferrer"><Button size="sm" variant="outline">PDF Prof. (turma)</Button></a>
                <a href={`/api/timetables/${id}/pdf?type=professor_disciplina`} target="_blank" rel="noreferrer"><Button size="sm" variant="outline">PDF Prof. (disc.)</Button></a>
                <a href={`/api/timetables/${id}/pdf?type=turma_disciplina`} target="_blank" rel="noreferrer"><Button size="sm" variant="outline">PDF Turmas</Button></a>
              </div>
            }
          >
            <div className="space-y-3">
              <Field label="Canal">
                <Select value={channel} onChange={(e) => setChannel(e.target.value as "email" | "whatsapp")}>
                  <option value="email">E-mail</option>
                  <option value="whatsapp">WhatsApp</option>
                </Select>
              </Field>
              <Field label="Destinatários">
                <Select value={targets} onChange={(e) => setTargets(e.target.value as "teachers" | "custom")}>
                  <option value="teachers">
                    Professores com {channel === "email" ? "e-mail" : "WhatsApp"} cadastrado (
                    {channel === "email"
                      ? view.teachers.filter((t) => t.email).length
                      : view.teachers.filter((t) => t.whatsapp).length}
                    )
                  </option>
                  <option value="custom">Lista personalizada</option>
                </Select>
              </Field>
              {targets === "custom" && (
                <Field label="Lista" hint="Separe por vírgula ou quebra de linha">
                  <textarea
                    className="w-full rounded-lg border border-ink-200 bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
                    rows={3}
                    value={customList}
                    onChange={(e) => setCustomList(e.target.value)}
                    placeholder={channel === "email" ? "professor@escola.edu.br" : "5511987654321"}
                  />
                </Field>
              )}
              <Field label="Mensagem">
                <textarea
                  className="w-full rounded-lg border border-ink-200 bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Mensagem opcional enviada junto com a grade."
                />
              </Field>
              <Button loading={busy} onClick={send} disabled={!approved}>
                {approved ? "Preparar envio" : "Aprove a grade antes de enviar"}
              </Button>
              <p className="text-[11px] text-ink-400">
                O envio por e-mail usa a API Resend quando a variável <code>RESEND_API_KEY</code> está configurada;
                caso contrário, o link <code>mailto:</code> é aberto com o PDF anexado ao e-mail. O WhatsApp abre a
                conversa com a mensagem e o link do PDF.
              </p>
            </div>

            {sendResults.length > 0 && (
              <div className="mt-4 space-y-2">
                <p className="text-xs font-semibold text-ink-700">Resultados</p>
                {sendResults.map((r, i) => (
                  <div key={i} className="flex items-center justify-between gap-2 rounded-lg border border-ink-200 px-3 py-2 text-xs">
                    <span className="text-ink-600">
                      {r.recipient} ·{" "}
                      <Badge tone={r.status === "enviado" ? "success" : r.status === "falhou" ? "danger" : "info"}>
                        {r.status}
                      </Badge>
                    </span>
                    {r.url && (
                      <a href={r.url} target="_blank" rel="noreferrer" className="text-brand-600 hover:underline">
                        abrir
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card title="Histórico de envios" bodyClassName="p-0">
            {!logs.length ? (
              <p className="px-5 py-8 text-sm text-ink-500">Nenhum envio registrado para esta grade.</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-ink-100 text-left text-xs uppercase tracking-wide text-ink-400">
                    <th className="px-5 py-2.5 font-medium">Canal</th>
                    <th className="px-3 py-2.5 font-medium">Destinatário</th>
                    <th className="px-3 py-2.5 font-medium">Status</th>
                    <th className="px-5 py-2.5 font-medium">Data</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => (
                    <tr key={log.id} className="border-b border-ink-100 last:border-0">
                      <td className="px-5 py-2.5 capitalize text-ink-600">{log.channel}</td>
                      <td className="px-3 py-2.5 text-ink-700">{log.recipient}</td>
                      <td className="px-3 py-2.5">
                        <Badge tone={log.status === "enviado" ? "success" : log.status === "falhou" ? "danger" : "info"}>
                          {log.status}
                        </Badge>
                      </td>
                      <td className="px-5 py-2.5 text-xs text-ink-500">{formatDateTime(log.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
