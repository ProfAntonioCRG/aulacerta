"use client";

import { useEffect, useState } from "react";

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
  Tabs,
} from "@/components/ui";
import { api, useFetch } from "@/lib/client";
import { ROOM_TYPE_LABELS } from "@/lib/types";

type Shift = { id: number; name: string; color: string; periods: unknown[] };
type Site = { id: number; name: string };
type Room = {
  id: number;
  name: string;
  siteId: number | null;
  capacity: number;
  roomType: string;
};
type ClassRow = {
  id: number;
  name: string;
  yearLevel: string | null;
  shiftId: number | null;
  siteId: number | null;
  size: number;
  defaultRoomId: number | null;
  shiftName: string | null;
  siteName: string | null;
  roomName: string | null;
  planCount: number;
};
type SubjectRow = {
  id: number;
  name: string;
  code: string | null;
  classId: number | null;
  className: string | null;
  lessonsTotal: number;
  asyncLessons: number;
  color: string;
  isHeavy: boolean;
  maxPerDay: number;
  preferDouble: boolean;
  isAsync: boolean;
  roomType: string | null;
  usage: number;
};

export default function RegistriesPage() {
  const [tab, setTab] = useState("turmas");
  const shifts = useFetch<Shift[]>("/api/shifts");
  const sitesState = useFetch<{ sites: Site[]; distances: unknown[] }>("/api/sites");
  const rooms = useFetch<Room[]>("/api/rooms");
  const classes = useFetch<ClassRow[]>("/api/classes");
  const subjects = useFetch<SubjectRow[]>("/api/subjects");
  const [notice, setNotice] = useState<{ tone: "success" | "danger"; text: string } | null>(null);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(t);
  }, [notice]);

  const sites = sitesState.data?.sites ?? [];

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-brand-600">Cadastro</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-900">
            Turmas, disciplinas e espaços
          </h1>
          <p className="mt-1 text-sm text-ink-500">
            Dados de entrada usados pelo motor de geração de horários.
          </p>
        </div>
        <Tabs
          active={tab}
          onChange={setTab}
          tabs={[
            { id: "turmas", label: "Turmas", badge: classes.data?.length ?? 0 },
            { id: "disciplinas", label: "Disciplinas", badge: subjects.data?.length ?? 0 },
            { id: "salas", label: "Salas", badge: rooms.data?.length ?? 0 },
          ]}
        />
      </header>

      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

      {tab === "turmas" && (
        <ClassesTab
          rows={classes.data ?? []}
          loading={classes.loading}
          shifts={shifts.data ?? []}
          sites={sites}
          rooms={rooms.data ?? []}
          reload={() => classes.reload()}
          notify={setNotice}
        />
      )}
      {tab === "disciplinas" && (
        <SubjectsTab
          rows={subjects.data ?? []}
          loading={subjects.loading}
          classes={classes.data ?? []}
          reload={() => subjects.reload()}
          notify={setNotice}
        />
      )}
      {tab === "salas" && (
        <RoomsTab
          rows={rooms.data ?? []}
          loading={rooms.loading}
          sites={sites}
          reload={() => rooms.reload()}
          notify={setNotice}
        />
      )}
    </div>
  );
}

type Notify = (n: { tone: "success" | "danger"; text: string }) => void;

/* ------------------------------- Turmas ------------------------------ */

function ClassesTab({
  rows,
  loading,
  shifts,
  sites,
  rooms,
  reload,
  notify,
}: {
  rows: ClassRow[];
  loading: boolean;
  shifts: Shift[];
  sites: Site[];
  rooms: Room[];
  reload: () => Promise<void>;
  notify: Notify;
}) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    id: 0,
    name: "",
    yearLevel: "",
    shiftId: "",
    siteId: "",
    size: 30,
    defaultRoomId: "",
  });
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!form.name.trim()) return notify({ tone: "danger", text: "Informe o nome da turma." });
    setSaving(true);
    try {
      const payload = {
        name: form.name,
        yearLevel: form.yearLevel || null,
        shiftId: form.shiftId ? Number(form.shiftId) : null,
        siteId: form.siteId ? Number(form.siteId) : null,
        size: form.size,
        defaultRoomId: form.defaultRoomId ? Number(form.defaultRoomId) : null,
      };
      if (form.id) await api(`/api/classes?id=${form.id}`, { method: "PATCH", json: payload });
      else await api("/api/classes", { method: "POST", json: payload });
      setOpen(false);
      await reload();
      notify({ tone: "success", text: "Turma salva." });
    } catch (error) {
      notify({ tone: "danger", text: error instanceof Error ? error.message : "Falha ao salvar" });
    } finally {
      setSaving(false);
    }
  }

  async function remove(row: ClassRow) {
    if (!confirm(`Excluir a turma ${row.name}? O plano de aulas dela também será removido.`)) return;
    try {
      await api(`/api/classes?id=${row.id}`, { method: "DELETE" });
      await reload();
      notify({ tone: "success", text: "Turma excluída." });
    } catch (error) {
      notify({ tone: "danger", text: error instanceof Error ? error.message : "Falha ao excluir" });
    }
  }

  return (
    <Card
      title="Turmas"
      subtitle="Grupo de alunos com turno, sede e sala padrão."
      bodyClassName="p-0"
      actions={
        <Button
          size="sm"
          onClick={() => {
            setForm({ id: 0, name: "", yearLevel: "", shiftId: "", siteId: "", size: 30, defaultRoomId: "" });
            setOpen(true);
          }}
        >
          + Nova turma
        </Button>
      }
    >
      {loading ? (
        <div className="flex items-center gap-2 px-5 py-10 text-sm text-ink-500">
          <Spinner /> Carregando...
        </div>
      ) : !rows.length ? (
        <div className="p-5">
          <EmptyState title="Nenhuma turma cadastrada" description="Cadastre as turmas para montar o plano de aulas." />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-ink-100 text-left text-xs uppercase tracking-wide text-ink-400">
                <th className="px-5 py-2.5 font-medium">Turma</th>
                <th className="px-3 py-2.5 font-medium">Ano / série</th>
                <th className="px-3 py-2.5 font-medium">Turno</th>
                <th className="px-3 py-2.5 font-medium">Sede</th>
                <th className="px-3 py-2.5 font-medium">Sala padrão</th>
                <th className="px-3 py-2.5 font-medium">Alunos</th>
                <th className="px-3 py-2.5 font-medium">Aulas</th>
                <th className="px-5 py-2.5 text-right font-medium">Ações</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b border-ink-100 last:border-0 hover:bg-ink-50/60">
                  <td className="px-5 py-3 font-medium text-ink-900">{row.name}</td>
                  <td className="px-3 py-3 text-ink-600">{row.yearLevel ?? "—"}</td>
                  <td className="px-3 py-3">
                    {row.shiftName ? <Badge tone="info">{row.shiftName}</Badge> : <Badge tone="warning">sem turno</Badge>}
                  </td>
                  <td className="px-3 py-3 text-ink-600">{row.siteName ?? "—"}</td>
                  <td className="px-3 py-3 text-ink-600">{row.roomName ?? "automática"}</td>
                  <td className="px-3 py-3 tabular-nums text-ink-600">{row.size}</td>
                  <td className="px-3 py-3 tabular-nums text-ink-600">{row.planCount}</td>
                  <td className="px-5 py-3">
                    <div className="flex justify-end gap-1.5">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setForm({
                            id: row.id,
                            name: row.name,
                            yearLevel: row.yearLevel ?? "",
                            shiftId: row.shiftId ? String(row.shiftId) : "",
                            siteId: row.siteId ? String(row.siteId) : "",
                            size: row.size,
                            defaultRoomId: row.defaultRoomId ? String(row.defaultRoomId) : "",
                          });
                          setOpen(true);
                        }}
                      >
                        Editar
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => remove(row)}>
                        Excluir
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={form.id ? "Editar turma" : "Nova turma"}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button loading={saving} onClick={save}>
              Salvar
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nome da turma">
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="9º Ano A" />
          </Field>
          <Field label="Ano / série">
            <Input
              value={form.yearLevel}
              onChange={(e) => setForm({ ...form, yearLevel: e.target.value })}
              placeholder="Ensino Fundamental"
            />
          </Field>
          <Field label="Turno">
            <Select value={form.shiftId} onChange={(e) => setForm({ ...form, shiftId: e.target.value })}>
              <option value="">Selecione</option>
              {shifts.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Sede / unidade">
            <Select value={form.siteId} onChange={(e) => setForm({ ...form, siteId: e.target.value })}>
              <option value="">Selecione</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Sala padrão" hint="Usada quando a disciplina não exige espaço específico">
            <Select value={form.defaultRoomId} onChange={(e) => setForm({ ...form, defaultRoomId: e.target.value })}>
              <option value="">Automática</option>
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Quantidade de alunos">
            <Input
              type="number"
              min={1}
              value={form.size}
              onChange={(e) => setForm({ ...form, size: Number(e.target.value) })}
            />
          </Field>
        </div>
      </Modal>
    </Card>
  );
}

/* ----------------------------- Disciplinas --------------------------- */

function SubjectsTab({
  rows,
  loading,
  classes,
  reload,
  notify,
}: {
  rows: SubjectRow[];
  loading: boolean;
  classes: ClassRow[];
  reload: () => Promise<void>;
  notify: Notify;
}) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    id: 0,
    name: "",
    code: "",
    classId: "",
    lessonsTotal: 2,
    asyncLessons: 0,
    color: "#2563eb",
  });
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!form.name.trim()) return notify({ tone: "danger", text: "Informe o nome da disciplina." });
    if (!form.classId) return notify({ tone: "danger", text: "Selecione a turma." });
    setSaving(true);
    try {
      const payload = {
        name: form.name,
        code: form.code || null,
        classId: Number(form.classId),
        lessonsTotal: Math.max(0, Number(form.lessonsTotal) || 0),
        asyncLessons: Math.max(0, Math.min(Number(form.asyncLessons) || 0, Number(form.lessonsTotal) || 0)),
        color: form.color,
      };
      if (form.id) await api(`/api/subjects?id=${form.id}`, { method: "PATCH", json: payload });
      else await api("/api/subjects", { method: "POST", json: payload });
      setOpen(false);
      await reload();
      notify({ tone: "success", text: "Disciplina salva." });
    } catch (error) {
      notify({ tone: "danger", text: error instanceof Error ? error.message : "Falha ao salvar" });
    } finally {
      setSaving(false);
    }
  }

  async function remove(row: SubjectRow) {
    if (!confirm(`Excluir a disciplina ${row.name}${row.className ? ` (${row.className})` : ""}?`)) return;
    try {
      await api(`/api/subjects?id=${row.id}`, { method: "DELETE" });
      await reload();
      notify({ tone: "success", text: "Disciplina excluída." });
    } catch (error) {
      notify({ tone: "danger", text: error instanceof Error ? error.message : "Falha ao excluir" });
    }
  }

  return (
    <Card
      title="Disciplinas"
      subtitle="Cadastre a disciplina por turma com a quantidade de aulas. Geminação (quantas vezes e dia da semana) é definida na aba do professor, conforme a necessidade dele."
      bodyClassName="p-0"
      actions={
        <Button
          size="sm"
          onClick={() => {
            setForm({ id: 0, name: "", code: "", classId: "", lessonsTotal: 2, asyncLessons: 0, color: "#2563eb" });
            setOpen(true);
          }}
        >
          + Nova disciplina
        </Button>
      }
    >
      {loading ? (
        <div className="flex items-center gap-2 px-5 py-10 text-sm text-ink-500"><Spinner /> Carregando...</div>
      ) : !rows.length ? (
        <div className="p-5"><EmptyState title="Nenhuma disciplina cadastrada" description="Informe nome, sigla, turma e quantidade de aulas." /></div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-ink-100 text-left text-xs uppercase tracking-wide text-ink-400">
                <th className="px-5 py-2.5 font-medium">Nome</th>
                <th className="px-3 py-2.5 font-medium">Sigla</th>
                <th className="px-3 py-2.5 font-medium">Turma</th>
                <th className="px-3 py-2.5 font-medium">Qtd. de aulas</th>
                <th className="px-3 py-2.5 font-medium">Assíncronas</th>
                <th className="px-5 py-2.5 text-right font-medium">Ações</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b border-ink-100 last:border-0 hover:bg-ink-50/60">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-2.5">
                      <span className="h-6 w-1.5 rounded-full" style={{ backgroundColor: row.color || "#2563eb" }} />
                      <span className="font-medium text-ink-900">{row.name}</span>
                    </div>
                  </td>
                  <td className="px-3 py-3 text-ink-600">{row.code ?? "—"}</td>
                  <td className="px-3 py-3 text-ink-700">{row.className ?? <span className="text-amber-600">sem turma</span>}</td>
                  <td className="px-3 py-3 tabular-nums text-ink-700">{row.lessonsTotal ?? 0}</td>
                  <td className="px-3 py-3">
                    {(row.asyncLessons ?? 0) > 0 ? <Badge tone="info">{row.asyncLessons} assíncrona(s)</Badge> : <span className="text-ink-400">0</span>}
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex justify-end gap-1.5">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setForm({
                            id: row.id,
                            name: row.name,
                            code: row.code ?? "",
                            classId: row.classId ? String(row.classId) : "",
                            lessonsTotal: row.lessonsTotal ?? 0,
                            asyncLessons: row.asyncLessons ?? 0,
                            color: row.color || "#2563eb",
                          });
                          setOpen(true);
                        }}
                      >
                        Editar
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => remove(row)}>Excluir</Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="border-t border-ink-100 px-5 py-3 text-[11px] text-ink-500">
        Geminadas (quantas vezes e dia da semana) são configuradas na <strong>aba do professor</strong>, na atribuição da disciplina, conforme a necessidade de cada professor.
      </p>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={form.id ? "Editar disciplina" : "Nova disciplina"}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button loading={saving} onClick={save}>Salvar</Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nome">
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ex.: Análise e Desenvolvimento de Sistemas" />
          </Field>
          <Field label="Sigla">
            <Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="ADS" />
          </Field>
          <Field label="Turma">
            <Select value={form.classId} onChange={(e) => setForm({ ...form, classId: e.target.value })}>
              <option value="">Selecione a turma</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Quantidade de aulas" hint="Total de aulas semanais desta disciplina na turma">
            <Input type="number" min={0} max={40} value={form.lessonsTotal}
              onChange={(e) => setForm({ ...form, lessonsTotal: Number(e.target.value) })} />
          </Field>
          <Field label="Aulas assíncronas (quantidade)" hint="Parte do total que é online/assíncrona (não aparece na turma)">
            <Input type="number" min={0} max={form.lessonsTotal} value={form.asyncLessons}
              onChange={(e) => setForm({ ...form, asyncLessons: Math.min(Number(e.target.value) || 0, form.lessonsTotal) })} />
          </Field>
          <Field label="Cor">
            <input type="color" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })}
              className="h-9 w-full cursor-pointer rounded-lg border border-ink-200 bg-white p-1" />
          </Field>
        </div>
        <div className="mt-3 rounded-lg border border-ink-100 bg-ink-50 px-3 py-2 text-[11px] text-ink-600">
          <strong>Geminadas:</strong> configure “quantas vezes” e o “dia da semana” na <strong>aba do professor</strong> (Disciplinas/Atribuições), pois a geminação depende da necessidade de cada professor.
        </div>
      </Modal>
    </Card>
  );
}

/* -------------------------------- Salas ------------------------------ */

function RoomsTab({
  rows,
  loading,
  sites,
  reload,
  notify,
}: {
  rows: Room[];
  loading: boolean;
  sites: Site[];
  reload: () => Promise<void>;
  notify: Notify;
}) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ id: 0, name: "", siteId: "", capacity: 30, roomType: "sala_aula" });
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!form.name.trim()) return notify({ tone: "danger", text: "Informe o nome da sala." });
    setSaving(true);
    try {
      const payload = {
        name: form.name,
        siteId: form.siteId ? Number(form.siteId) : null,
        capacity: form.capacity,
        roomType: form.roomType,
      };
      if (form.id) await api(`/api/rooms?id=${form.id}`, { method: "PATCH", json: payload });
      else await api("/api/rooms", { method: "POST", json: payload });
      setOpen(false);
      await reload();
      notify({ tone: "success", text: "Sala salva." });
    } catch (error) {
      notify({ tone: "danger", text: error instanceof Error ? error.message : "Falha ao salvar" });
    } finally {
      setSaving(false);
    }
  }

  async function remove(row: Room) {
    if (!confirm(`Excluir a sala ${row.name}?`)) return;
    try {
      await api(`/api/rooms?id=${row.id}`, { method: "DELETE" });
      await reload();
      notify({ tone: "success", text: "Sala excluída." });
    } catch (error) {
      notify({ tone: "danger", text: error instanceof Error ? error.message : "Falha ao excluir" });
    }
  }

  return (
    <Card
      title="Espaços físicos"
      subtitle="Salas de aula, laboratórios, quadras e salas ambiente com capacidade."
      bodyClassName="p-0"
      actions={
        <Button
          size="sm"
          onClick={() => {
            setForm({ id: 0, name: "", siteId: "", capacity: 30, roomType: "sala_aula" });
            setOpen(true);
          }}
        >
          + Nova sala
        </Button>
      }
    >
      {loading ? (
        <div className="flex items-center gap-2 px-5 py-10 text-sm text-ink-500">
          <Spinner /> Carregando...
        </div>
      ) : !rows.length ? (
        <div className="p-5">
          <EmptyState title="Nenhuma sala cadastrada" description="Sem salas, o otimizador não consegue alocar as aulas." />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-ink-100 text-left text-xs uppercase tracking-wide text-ink-400">
                <th className="px-5 py-2.5 font-medium">Sala</th>
                <th className="px-3 py-2.5 font-medium">Tipo</th>
                <th className="px-3 py-2.5 font-medium">Sede</th>
                <th className="px-3 py-2.5 font-medium">Capacidade</th>
                <th className="px-5 py-2.5 text-right font-medium">Ações</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b border-ink-100 last:border-0 hover:bg-ink-50/60">
                  <td className="px-5 py-3 font-medium text-ink-900">{row.name}</td>
                  <td className="px-3 py-3 text-ink-600">{ROOM_TYPE_LABELS[row.roomType] ?? row.roomType}</td>
                  <td className="px-3 py-3 text-ink-600">
                    {sites.find((s) => s.id === row.siteId)?.name ?? "—"}
                  </td>
                  <td className="px-3 py-3 tabular-nums text-ink-600">{row.capacity} alunos</td>
                  <td className="px-5 py-3">
                    <div className="flex justify-end gap-1.5">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setForm({
                            id: row.id,
                            name: row.name,
                            siteId: row.siteId ? String(row.siteId) : "",
                            capacity: row.capacity,
                            roomType: row.roomType,
                          });
                          setOpen(true);
                        }}
                      >
                        Editar
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => remove(row)}>
                        Excluir
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={form.id ? "Editar sala" : "Nova sala"}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button loading={saving} onClick={save}>
              Salvar
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nome" className="sm:col-span-2">
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="Sede / unidade">
            <Select value={form.siteId} onChange={(e) => setForm({ ...form, siteId: e.target.value })}>
              <option value="">Selecione</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Tipo de espaço">
            <Select value={form.roomType} onChange={(e) => setForm({ ...form, roomType: e.target.value })}>
              {Object.entries(ROOM_TYPE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Capacidade">
            <Input
              type="number"
              min={1}
              value={form.capacity}
              onChange={(e) => setForm({ ...form, capacity: Number(e.target.value) })}
            />
          </Field>
        </div>
      </Modal>
    </Card>
  );
}
