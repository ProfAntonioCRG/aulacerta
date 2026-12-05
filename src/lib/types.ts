export type Weights = {
  /** janelas (tempo ocioso) do professor entre aulas */
  teacherWindows: number;
  /** janelas da turma no dia */
  classWindows: number;
  /** evitar aulas seguidas da mesma disciplina no mesmo dia */
  sameSubjectDay: number;
  /** disciplinas pesadas nos primeiros horários */
  heavyLate: number;
  /** aulas geminadas (2 períodos seguidos) */
  doubleLessons: number;
  /** troca de sede no mesmo dia */
  siteChange: number;
  /** aulas da mesma disciplina em dias consecutivos */
  consecutiveDays: number;
};

export const DEFAULT_WEIGHTS: Weights = {
  teacherWindows: 10,
  classWindows: 4,
  sameSubjectDay: 12,
  heavyLate: 3,
  doubleLessons: 6,
  siteChange: 8,
  consecutiveDays: 2,
};

export type EngineOptions = {
  restarts: number;
  iterations: number;
  seed: number;
  timeBudgetMs: number;
};

export const DEFAULT_ENGINE: EngineOptions = {
  restarts: 3,
  iterations: 2500,
  seed: 42,
  timeBudgetMs: 8000,
};

export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export const WEEKDAY_LABELS: Record<number, string> = {
  1: "Domingo",
  2: "Segunda",
  3: "Terça",
  4: "Quarta",
  5: "Quinta",
  6: "Sexta",
  7: "Sábado",
};

export const WEEKDAY_SHORT: Record<number, string> = {
  1: "Dom",
  2: "Seg",
  3: "Ter",
  4: "Qua",
  5: "Qui",
  6: "Sex",
  7: "Sáb",
};

export const ROOM_TYPE_LABELS: Record<string, string> = {
  sala_aula: "Sala de aula",
  laboratorio: "Laboratório",
  sala_ambiente: "Sala ambiente",
  quadra: "Quadra",
  auditorio: "Auditório",
  biblioteca: "Biblioteca",
  outro: "Outro",
};

export type PeriodLite = {
  id: number;
  shiftId: number;
  periodIndex: number;
  startTime: string;
  endTime: string;
  isBreak: boolean;
};

export type TeacherLite = {
  id: number;
  name: string;
  maxHoursPerDay: number;
  maxHoursPerWeek: number;
  siteId: number | null;
};

export type ClassLite = {
  id: number;
  name: string;
  shiftId: number | null;
  siteId: number | null;
  size: number;
  defaultRoomId: number | null;
};

export type SubjectLite = {
  id: number;
  name: string;
  code: string | null;
  color: string;
  isHeavy: boolean;
  maxPerDay: number;
  preferDouble: boolean;
  roomType: string | null;
};

export type RoomLite = {
  id: number;
  name: string;
  siteId: number | null;
  capacity: number;
  roomType: string;
};

export type SiteLite = { id: number; name: string };
export type DistanceLite = { from: number; to: number; minutes: number };

export type LessonPlanLite = {
  id: number;
  classId: number;
  subjectId: number;
  teacherId: number | null;
  roomId: number | null;
  periodsPerWeek: number;
  maxPerDay: number;
  preferDouble: boolean;
  doubleCount?: number;
  doubleWeekday?: number | null;
  isAsync: boolean;
};

export type SchedulerInput = {
  weekdays: number[];
  periods: PeriodLite[];
  sites: SiteLite[];
  distances: DistanceLite[];
  rooms: RoomLite[];
  teachers: TeacherLite[];
  availability: {
    teacherId: number;
    weekday: number;
    periodId: number;
    available: boolean;
  }[];
  classes: ClassLite[];
  subjects: SubjectLite[];
  lessonPlans: LessonPlanLite[];
  weights: Weights;
};

export type SlotKind = "aula" | "haf" | "async";

export type GeneratedSlot = {
  lessonPlanId: number | null;
  classId: number | null;
  teacherId: number | null;
  subjectId: number | null;
  roomId: number | null;
  siteId: number | null;
  weekday: number;
  periodId: number;
  periodIndex: number;
  groupId: number | null;
  slotKind: SlotKind;
  label: string | null;
};

export type UnplacedLesson = {
  lessonPlanId: number | null;
  classId: number | null;
  subjectId: number | null;
  teacherId?: number | null;
  missing: number;
  reason: string;
};

export type GenerationResult = {
  slots: GeneratedSlot[];
  unplaced: UnplacedLesson[];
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

/** Tabela HAF padrão 15/5 (hora-aula regência -> hora-atividade) */
export const DEFAULT_HAF_TABLE: { regency: number; haf: number }[] = [
  { regency: 1, haf: 0 }, { regency: 2, haf: 0 }, { regency: 3, haf: 1 },
  { regency: 4, haf: 1 }, { regency: 5, haf: 2 }, { regency: 6, haf: 2 },
  { regency: 7, haf: 2 }, { regency: 8, haf: 2 }, { regency: 9, haf: 3 },
  { regency: 10, haf: 3 }, { regency: 11, haf: 4 }, { regency: 12, haf: 4 },
  { regency: 13, haf: 4 }, { regency: 14, haf: 4 }, { regency: 15, haf: 5 },
  { regency: 16, haf: 5 }, { regency: 17, haf: 5 }, { regency: 18, haf: 6 },
  { regency: 19, haf: 6 }, { regency: 20, haf: 6 }, { regency: 21, haf: 7 },
  { regency: 22, haf: 7 }, { regency: 23, haf: 7 }, { regency: 24, haf: 8 },
  { regency: 25, haf: 8 }, { regency: 26, haf: 8 }, { regency: 27, haf: 9 },
  { regency: 28, haf: 9 }, { regency: 29, haf: 10 }, { regency: 30, haf: 10 },
];

export function hafForRegency(regency: number, table: { regency: number; haf: number }[] = DEFAULT_HAF_TABLE): number {
  if (regency <= 0) return 0;
  const sorted = [...table].sort((a, b) => a.regency - b.regency);
  let haf = 0;
  for (const row of sorted) {
    if (row.regency <= regency) haf = row.haf;
  }
  // extrapola linearmente se além da tabela (3 regências ~ 1 HAF na progressão)
  const last = sorted[sorted.length - 1];
  if (last && regency > last.regency) {
    const extra = regency - last.regency;
    haf = last.haf + Math.floor(extra / 3);
  }
  return Math.max(0, haf);
}
