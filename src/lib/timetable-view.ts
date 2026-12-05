import type { TimetableBundle } from "@/lib/data";
import type { PdfGrid, PdfInput } from "@/lib/pdf";
import { WEEKDAY_SHORT } from "@/lib/types";

export type SlotKind = "aula" | "haf" | "async";

export type ViewSlot = {
  id: number;
  lessonPlanId: number | null;
  classId: number | null;
  className: string | null;
  classCode: string | null;
  teacherId: number | null;
  teacherName: string | null;
  teacherColor: string | null;
  subjectId: number | null;
  subjectName: string | null;
  subjectColor: string | null;
  roomId: number | null;
  roomName: string | null;
  siteId: number | null;
  weekday: number;
  periodId: number;
  periodIndex: number;
  groupId: number | null;
  slotKind: SlotKind;
  label: string | null;
};

export type ViewConflict = {
  type: "professor" | "turma" | "sala" | "carga";
  id: number;
  weekday: number;
  periodId: number;
  detail: string;
};

export type TimetableView = {
  timetable: TimetableBundle["timetable"];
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
    siteId: number | null;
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
  subjects: { id: number; name: string; color: string; code: string | null }[];
  slots: ViewSlot[];
  conflicts: ViewConflict[];
};

export type PdfReportType =
  | "professor_turma"
  | "professor_disciplina"
  | "turma_disciplina"
  | "turma_completa"
  | "geral";

function shortName(name: string | null | undefined): string | null {
  if (!name) return null;
  // tenta extrair código curto tipo "6A", "7B", "3AFD"
  const m = name.match(/\b(\d+\s*[A-Z]{1,4})\b/i);
  if (m) return m[1].replace(/\s+/g, "").toUpperCase();
  return name.length <= 6 ? name : name.split(/\s+/)[0];
}

export function buildView(bundle: TimetableBundle, weekdays: number[]): TimetableView {
  const classById = new Map(bundle.classes.map((c) => [c.id, c]));
  const teacherById = new Map(bundle.teachers.map((t) => [t.id, t]));
  const subjectById = new Map(bundle.subjects.map((s) => [s.id, s]));
  const roomById = new Map(bundle.rooms.map((r) => [r.id, r]));
  const siteById = new Map(bundle.sites.map((s) => [s.id, s]));
  const shiftById = new Map(bundle.shifts.map((s) => [s.id, s]));

  const slots: ViewSlot[] = bundle.slots.map((s) => {
    const cls = s.classId != null ? classById.get(s.classId) : undefined;
    const teacher = s.teacherId != null ? teacherById.get(s.teacherId) : undefined;
    const subject = s.subjectId != null ? subjectById.get(s.subjectId) : undefined;
    const room = s.roomId != null ? roomById.get(s.roomId) : undefined;
    const kind = ((s as { slotKind?: string }).slotKind as SlotKind) ?? "aula";
    return {
      id: s.id,
      lessonPlanId: s.lessonPlanId,
      classId: s.classId ?? null,
      className: cls?.name ?? null,
      classCode: shortName(cls?.name),
      teacherId: s.teacherId ?? null,
      teacherName: teacher?.name ?? null,
      teacherColor: teacher?.color ?? null,
      subjectId: s.subjectId ?? null,
      subjectName: kind === "haf" ? "HAF" : (subject?.name ?? null),
      subjectColor: kind === "haf" ? "#f59e0b" : (subject?.color ?? "#64748b"),
      roomId: s.roomId ?? null,
      roomName: room?.name ?? null,
      siteId: s.siteId ?? null,
      weekday: s.weekday,
      periodId: s.periodId,
      periodIndex: s.periodIndex,
      groupId: s.groupId,
      slotKind: kind,
      label: (s as { label?: string | null }).label ?? null,
    };
  });

  const conflicts: ViewConflict[] = [];
  const buckets = new Map<string, { type: ViewConflict["type"]; id: number; slot: ViewSlot; name: string }[]>();
  for (const s of slots) {
    const push = (type: ViewConflict["type"], id: number, name: string) => {
      const key = `${type}|${id}|${s.weekday}|${s.periodId}`;
      const list = buckets.get(key) ?? [];
      list.push({ type, id, slot: s, name });
      buckets.set(key, list);
    };
    if (s.slotKind === "aula" && s.classId != null) push("turma", s.classId, s.className ?? "");
    if (s.teacherId != null) push("professor", s.teacherId, s.teacherName ?? "");
    if (s.slotKind === "aula" && s.roomId != null) push("sala", s.roomId, s.roomName ?? "");
  }
  for (const list of buckets.values()) {
    if (list.length < 2) continue;
    const first = list[0];
    conflicts.push({
      type: first.type,
      id: first.id,
      weekday: first.slot.weekday,
      periodId: first.slot.periodId,
      detail: `${first.name} alocado em ${list.length} lugares ao mesmo tempo`,
    });
  }

  const perTeacherDay = new Map<string, ViewSlot[]>();
  for (const s of slots) {
    if (s.teacherId == null) continue;
    const key = `${s.teacherId}|${s.weekday}`;
    const list = perTeacherDay.get(key) ?? [];
    list.push(s);
    perTeacherDay.set(key, list);
  }
  for (const [key, list] of perTeacherDay) {
    const teacherId = Number(key.split("|")[0]);
    const max = teacherById.get(teacherId)?.maxHoursPerDay ?? 99;
    // HAF conta na jornada mas pode exceder carga de sala — alerta suave
    const regency = list.filter((x) => x.slotKind === "aula").length;
    if (regency > max) {
      conflicts.push({
        type: "carga",
        id: teacherId,
        weekday: list[0].weekday,
        periodId: list[0].periodId,
        detail: `${list[0].teacherName}: ${regency} aulas em sala no dia (máximo ${max})`,
      });
    }
  }

  return {
    timetable: bundle.timetable,
    weekdays: weekdays.length ? weekdays : Array.from(new Set(slots.map((s) => s.weekday))).sort(),
    shifts: bundle.shifts.map((s) => ({
      id: s.id,
      name: s.name,
      color: s.color,
      periods: bundle.periods.filter((p) => p.shiftId === s.id),
    })),
    classes: bundle.classes.map((c) => ({
      id: c.id,
      name: c.name,
      yearLevel: c.yearLevel,
      shiftId: c.shiftId,
      shiftName: c.shiftId != null ? shiftById.get(c.shiftId)?.name ?? null : null,
      siteId: c.siteId,
      siteName: c.siteId != null ? siteById.get(c.siteId)?.name ?? null : null,
    })),
    teachers: bundle.teachers.map((t) => ({
      id: t.id,
      name: t.name,
      color: t.color,
      email: t.email,
      whatsapp: t.whatsapp,
      maxHoursPerDay: t.maxHoursPerDay,
      portalToken: t.portalToken,
    })),
    subjects: bundle.subjects.map((s) => ({ id: s.id, name: s.name, color: s.color, code: s.code })),
    slots,
    conflicts,
  };
}

function cellForTeacher(slot: ViewSlot, type: PdfReportType): { label: string; color: string | null } {
  if (slot.slotKind === "haf") return { label: "HAF", color: "#fef3c7" };
  if (slot.slotKind === "async") {
    if (type === "professor_turma") return { label: `ASSÍNC. ${slot.classCode ?? ""}`.trim(), color: "#e0e7ff" };
    return { label: `ASSÍNC. ${slot.subjectName ?? ""} ${slot.classCode ?? ""}`.trim(), color: "#e0e7ff" };
  }
  if (type === "professor_turma") {
    return { label: slot.classCode ?? slot.className ?? "—", color: null };
  }
  // professor_disciplina
  const subj = slot.subjectName ?? "—";
  const cls = slot.classCode ?? slot.className ?? "";
  return { label: cls ? `${subj} / ${cls}` : subj, color: slot.subjectColor };
}

function cellForClass(slot: ViewSlot, type: PdfReportType): { label: string; color: string | null } {
  if (slot.slotKind === "haf" || slot.slotKind === "async") return { label: "", color: null }; // não aparece na turma
  if (type === "turma_disciplina") {
    return { label: slot.subjectName ?? "—", color: slot.subjectColor };
  }
  // turma_completa
  const subj = slot.subjectName ?? "—";
  const prof = slot.teacherName ?? "";
  return { label: prof ? `${subj}\n${prof}` : subj, color: slot.subjectColor };
}

export function buildPdfInput(
  view: TimetableView,
  school: { name: string; year: string },
  origin: string,
  type: PdfReportType = "turma_disciplina",
): PdfInput {
  const weekdayLabels = view.weekdays.map((d) => WEEKDAY_SHORT[d] ?? String(d));
  const grids: PdfGrid[] = [];

  if (type === "turma_disciplina" || type === "turma_completa") {
    const slotsByClass = new Map<number, ViewSlot[]>();
    for (const s of view.slots) {
      if (s.classId == null || s.slotKind === "haf" || s.slotKind === "async") continue;
      const list = slotsByClass.get(s.classId) ?? [];
      list.push(s);
      slotsByClass.set(s.classId, list);
    }
    for (const cls of view.classes) {
      const shift = view.shifts.find((s) => s.id === cls.shiftId);
      if (!shift) continue;
      const list = slotsByClass.get(cls.id) ?? [];
      const rows = shift.periods.map((p) => ({
        label: p.isBreak ? "Intervalo" : `${p.startTime}`,
        sub: p.isBreak ? "" : `${p.endTime}`,
        cells: view.weekdays.map((d) => {
          const found = list.find((s) => s.weekday === d && s.periodIndex === p.periodIndex);
          if (!found) return null;
          return cellForClass(found, type);
        }),
      }));
      grids.push({
        title: `Turma: ${cls.name}`,
        subtitle: [shift.name, cls.siteName ? `Sede: ${cls.siteName}` : null, type === "turma_disciplina" ? "Disciplinas" : "Disciplinas e professores"].filter(Boolean).join("  ·  "),
        rows,
      });
    }
  } else if (type === "professor_turma" || type === "professor_disciplina") {
    const slotsByTeacher = new Map<number, ViewSlot[]>();
    for (const s of view.slots) {
      if (s.teacherId == null) continue;
      const list = slotsByTeacher.get(s.teacherId) ?? [];
      list.push(s);
      slotsByTeacher.set(s.teacherId, list);
    }
    const teachers = [...view.teachers].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
    for (const teacher of teachers) {
      const list = slotsByTeacher.get(teacher.id) ?? [];
      if (!list.length) continue;
      // descobre turnos usados pelo professor
      const shiftIds = new Set<number>();
      for (const s of list) {
        const cls = view.classes.find((c) => c.id === s.classId);
        if (cls?.shiftId) shiftIds.add(cls.shiftId);
        const p = view.shifts.flatMap((sh) => sh.periods).find((pp) => pp.id === s.periodId);
        if (p) {
          const sh = view.shifts.find((sh) => sh.periods.some((pp) => pp.id === p.id));
          if (sh) shiftIds.add(sh.id);
        }
      }
      const relevantShifts = view.shifts.filter((s) => shiftIds.size === 0 || shiftIds.has(s.id));
      for (const shift of relevantShifts.length ? relevantShifts : view.shifts.slice(0, 1)) {
        const rows = shift.periods.map((p) => ({
          label: p.isBreak ? "Intervalo" : `${p.startTime}`,
          sub: p.isBreak ? "" : `${p.endTime}`,
          cells: view.weekdays.map((d) => {
            const found = list.find((s) => s.weekday === d && s.periodIndex === p.periodIndex);
            if (!found) return null;
            return cellForTeacher(found, type);
          }),
        }));
        grids.push({
          title: teacher.name,
          subtitle: `${shift.name} · ${list.filter((s) => s.slotKind === "aula").length} aulas em sala · ${list.filter((s) => s.slotKind === "haf").length} HAF`,
          rows,
        });
      }
    }
  } else if (type === "geral") {
    // matriz geral: uma linha por professor, colunas por dia×período (simplificado por turno)
    const slotsByTeacher = new Map<number, ViewSlot[]>();
    for (const s of view.slots) {
      if (s.teacherId == null) continue;
      const list = slotsByTeacher.get(s.teacherId) ?? [];
      list.push(s);
      slotsByTeacher.set(s.teacherId, list);
    }
    for (const shift of view.shifts) {
      const teachPeriods = shift.periods.filter((p) => !p.isBreak);
      const cols: string[] = [];
      for (const d of view.weekdays) for (const p of teachPeriods) cols.push(`${WEEKDAY_SHORT[d]} ${p.periodIndex}ª`);
      const rows = [...view.teachers].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")).map((t) => {
        const list = slotsByTeacher.get(t.id) ?? [];
        return {
          label: t.name,
          sub: "",
          cells: view.weekdays.flatMap((d) =>
            teachPeriods.map((p) => {
              const found = list.find((s) => s.weekday === d && s.periodIndex === p.periodIndex);
              if (!found) return null;
              if (found.slotKind === "haf") return { label: "HAF", color: "#fef3c7" };
              if (found.slotKind === "async") return { label: "ASSÍNC.", color: "#e0e7ff" };
              return { label: found.classCode ?? found.className ?? "—", color: null };
            }),
          ),
        };
      });
      grids.push({
        title: `Relação de Professores (Geral) — ${shift.name}`,
        subtitle: "Professores em ordem alfabética · células = turma (ou HAF)",
        rows,
        // override weekdayLabels via custom handling below not possible with current PdfGrid; keep simple
      } as PdfGrid);
      // Nota: o layout geral usa muitas colunas; a versão individual é mais legível.
      void cols;
    }
  }

  const titleMap: Record<PdfReportType, string> = {
    professor_turma: "Horário dos Professores — Turma por período",
    professor_disciplina: "Horário dos Professores — Disciplina e Turma",
    turma_disciplina: "Horário das Turmas — Disciplinas",
    turma_completa: "Horário das Turmas — Disciplinas e Professores",
    geral: "Relação Geral de Professores",
  };

  return {
    schoolName: school.name,
    year: school.year,
    title: `${view.timetable.name} · ${titleMap[type] ?? ""}`,
    footer: `Gerado em ${new Date(view.timetable.generatedAt).toLocaleString("pt-BR")} · ${origin}`,
    weekdayLabels,
    summary: [
      `Turmas: ${view.classes.length}   ·   Professores: ${view.teachers.length}   ·   Aulas: ${view.slots.filter((s) => s.slotKind === "aula").length}`,
      view.conflicts.length ? `Atenção: ${view.conflicts.length} conflito(s)` : "Nenhum conflito de professor, turma ou sala",
      `Qualidade da grade: ${view.timetable.score}/100`,
    ],
    grids,
  };
}
