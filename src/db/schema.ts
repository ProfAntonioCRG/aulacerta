import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const timetableStatusEnum = pgEnum("timetable_status", [
  "rascunho",
  "aprovada",
  "arquivada",
]);

export const roomTypeEnum = pgEnum("room_type", [
  "sala_aula",
  "laboratorio",
  "sala_ambiente",
  "quadra",
  "auditorio",
  "biblioteca",
  "outro",
]);

export const channelEnum = pgEnum("send_channel", ["email", "whatsapp"]);

export const slotKindEnum = pgEnum("slot_kind", ["aula", "haf", "async"]);

/** Identidade visual da aplicação. Nenhum dado de professor é armazenado aqui. */
export const applicationAssets = pgTable("application_assets", {
  key: text("key").primaryKey(),
  content: text("content").notNull(),
  mimeType: text("mime_type").notNull(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

/* ------------------------------------------------------------------ */
/* Configuração da escola (registro único)                             */
/* ------------------------------------------------------------------ */

export const schoolSettings = pgTable("school_settings", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().default("Minha Escola"),
  year: text("year").notNull().default(String(new Date().getFullYear())),
  /** dias letivos: 2 = segunda ... 7 = sábado */
  weekdays: jsonb("weekdays").$type<number[]>().notNull().default([2, 3, 4, 5, 6]),
  notifyEmail: text("notify_email"),
  notifyWhatsapp: text("notify_whatsapp"),
  /** pesos das restrições flexíveis do otimizador */
  weights: jsonb("weights").$type<Record<string, number>>().notNull().default({}),
  /** parâmetros do motor de geração */
  engine: jsonb("engine")
    .$type<Record<string, number>>()
    .notNull()
    .default({}),
  /** tabela HAF: hora-aula regência -> hora-atividade */
  hafTable: jsonb("haf_table")
    .$type<{ regency: number; haf: number }[]>()
    .notNull()
    .default([]),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

/* ------------------------------------------------------------------ */
/* Turno e períodos (aulas)                                            */
/* ------------------------------------------------------------------ */

export const shifts = pgTable(
  "shifts",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    color: text("color").notNull().default("#2563eb"),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [uniqueIndex("shifts_name_idx").on(t.name)],
);

export const periods = pgTable(
  "periods",
  {
    id: serial("id").primaryKey(),
    shiftId: integer("shift_id")
      .notNull()
      .references(() => shifts.id, { onDelete: "cascade" }),
    /** ordem dentro do turno, começando em 1 */
    periodIndex: integer("period_index").notNull(),
    startTime: text("start_time").notNull(),
    endTime: text("end_time").notNull(),
    /** recreio / intervalo — não recebe aulas */
    isBreak: boolean("is_break").notNull().default(false),
  },
  (t) => [uniqueIndex("periods_shift_index_idx").on(t.shiftId, t.periodIndex)],
);

/* ------------------------------------------------------------------ */
/* Sedes / unidades e deslocamento                                     */
/* ------------------------------------------------------------------ */

export const sites = pgTable(
  "sites",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    address: text("address"),
  },
  (t) => [uniqueIndex("sites_name_idx").on(t.name)],
);

export const siteDistances = pgTable(
  "site_distances",
  {
    id: serial("id").primaryKey(),
    fromSiteId: integer("from_site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    toSiteId: integer("to_site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    minutes: integer("minutes").notNull().default(0),
  },
  (t) => [uniqueIndex("site_distance_pair_idx").on(t.fromSiteId, t.toSiteId)],
);

/* ------------------------------------------------------------------ */
/* Profissionais                                                       */
/* ------------------------------------------------------------------ */

export const teachers = pgTable(
  "teachers",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email"),
    whatsapp: text("whatsapp"),
    color: text("color").notNull().default("#0ea5e9"),
    siteId: integer("site_id").references(() => sites.id, { onDelete: "set null" }),
    maxHoursPerDay: integer("max_hours_per_day").notNull().default(6),
    maxHoursPerWeek: integer("max_hours_per_week").notNull().default(24),
    /** token público usado no portal de disponibilidade (sem login) */
    portalToken: text("portal_token").notNull(),
    availabilityUpdatedAt: timestamp("availability_updated_at"),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("teachers_portal_token_idx").on(t.portalToken)],
);

export const teacherAvailability = pgTable(
  "teacher_availability",
  {
    id: serial("id").primaryKey(),
    teacherId: integer("teacher_id")
      .notNull()
      .references(() => teachers.id, { onDelete: "cascade" }),
    weekday: integer("weekday").notNull(),
    periodId: integer("period_id")
      .notNull()
      .references(() => periods.id, { onDelete: "cascade" }),
    available: boolean("available").notNull().default(true),
  },
  (t) => [
    uniqueIndex("teacher_availability_idx").on(t.teacherId, t.weekday, t.periodId),
    index("teacher_availability_teacher_idx").on(t.teacherId),
  ],
);

/* ------------------------------------------------------------------ */
/* Turmas, disciplinas e salas                                         */
/* ------------------------------------------------------------------ */

export const classes = pgTable(
  "classes",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    yearLevel: text("year_level"),
    shiftId: integer("shift_id").references(() => shifts.id, { onDelete: "set null" }),
    siteId: integer("site_id").references(() => sites.id, { onDelete: "set null" }),
    size: integer("size").notNull().default(30),
    defaultRoomId: integer("default_room_id"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("classes_name_year_idx").on(t.name, t.yearLevel)],
);

export const subjects = pgTable(
  "subjects",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    code: text("code"),
    classId: integer("class_id").references(() => classes.id, { onDelete: "cascade" }),
    /** total de aulas semanais desta disciplina na turma */
    lessonsTotal: integer("lessons_total").notNull().default(0),
    /** quantidade de aulas assíncronas (dentro do total) */
    asyncLessons: integer("async_lessons").notNull().default(0),
    color: text("color").notNull().default("#64748b"),
    /** disciplina "pesada": preferir os primeiros horários do dia */
    isHeavy: boolean("is_heavy").notNull().default(false),
    maxPerDay: integer("max_per_day").notNull().default(2),
    /** exige aulas geminadas (2 períodos seguidos) quando possível */
    preferDouble: boolean("prefer_double").notNull().default(false),
    /** disciplina assíncrona (online): aparece só no horário do professor */
    isAsync: boolean("is_async").notNull().default(false),
    roomType: roomTypeEnum("room_type"),
  },
  (t) => [uniqueIndex("subjects_name_class_idx").on(t.name, t.classId)],
);

export const rooms = pgTable(
  "rooms",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    siteId: integer("site_id").references(() => sites.id, { onDelete: "set null" }),
    capacity: integer("capacity").notNull().default(30),
    roomType: roomTypeEnum("room_type").notNull().default("sala_aula"),
  },
  (t) => [uniqueIndex("rooms_name_idx").on(t.name)],
);

/* ------------------------------------------------------------------ */
/* Plano de aulas: turma + disciplina + professor + carga semanal       */
/* ------------------------------------------------------------------ */

export const lessonPlans = pgTable(
  "lesson_plans",
  {
    id: serial("id").primaryKey(),
    classId: integer("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    subjectId: integer("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "cascade" }),
    teacherId: integer("teacher_id").references(() => teachers.id, {
      onDelete: "set null",
    }),
    roomId: integer("room_id").references(() => rooms.id, { onDelete: "set null" }),
    periodsPerWeek: integer("periods_per_week").notNull().default(2),
    /** máximo de aulas desta atribuição por dia */
    maxPerDay: integer("max_per_day").notNull().default(2),
    preferDouble: boolean("prefer_double").notNull().default(false),
    /** quantas vezes geminar por semana (0 = nenhuma) */
    doubleCount: integer("double_count").notNull().default(0),
    /** dia da semana preferencial para geminar (2=seg..7=sab) */
    doubleWeekday: integer("double_weekday"),
    /** aula assíncrona: conta para o professor/HAF, não aparece na turma */
    isAsync: boolean("is_async").notNull().default(false),
    /** aulas já fixadas manualmente não são movidas pelo otimizador */
    locked: boolean("locked").notNull().default(false),
  },
  (t) => [
    uniqueIndex("lesson_plans_unique_idx").on(
      t.classId,
      t.subjectId,
      t.teacherId,
    ),
  ],
);

/* ------------------------------------------------------------------ */
/* Grades geradas                                                      */
/* ------------------------------------------------------------------ */

export const timetables = pgTable("timetables", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  status: timetableStatusEnum("status").notNull().default("rascunho"),
  score: integer("score").notNull().default(0),
  stats: jsonb("stats").$type<Record<string, unknown>>().notNull().default({}),
  weights: jsonb("weights").$type<Record<string, number>>().notNull().default({}),
  generatedAt: timestamp("generated_at").notNull().defaultNow(),
  approvedAt: timestamp("approved_at"),
});

export const timetableSlots = pgTable(
  "timetable_slots",
  {
    id: serial("id").primaryKey(),
    timetableId: integer("timetable_id")
      .notNull()
      .references(() => timetables.id, { onDelete: "cascade" }),
    lessonPlanId: integer("lesson_plan_id").references(() => lessonPlans.id, {
      onDelete: "set null",
    }),
    classId: integer("class_id"),
    teacherId: integer("teacher_id"),
    subjectId: integer("subject_id"),
    roomId: integer("room_id"),
    siteId: integer("site_id"),
    weekday: integer("weekday").notNull(),
    periodId: integer("period_id").notNull(),
    periodIndex: integer("period_index").notNull(),
    /** grupo de aula geminada */
    groupId: integer("group_id"),
    /** aula regular, HAF ou assíncrona */
    slotKind: slotKindEnum("slot_kind").notNull().default("aula"),
    /** rótulo livre (ex: sigla da turma no modo compacto) */
    label: text("label"),
  },
  (t) => [
    index("timetable_slots_timetable_idx").on(t.timetableId),
    index("timetable_slots_class_idx").on(t.classId),
    index("timetable_slots_teacher_idx").on(t.teacherId),
  ],
);

/* ------------------------------------------------------------------ */
/* Envio / notificação de grades (e-mail e WhatsApp)                   */
/* ------------------------------------------------------------------ */

export const sendLogs = pgTable("send_logs", {
  id: serial("id").primaryKey(),
  timetableId: integer("timetable_id")
    .notNull()
    .references(() => timetables.id, { onDelete: "cascade" }),
  channel: channelEnum("channel").notNull(),
  recipient: text("recipient").notNull(),
  message: text("message"),
  status: text("status").notNull().default("preparado"),
  provider: text("provider"),
  detail: text("detail"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});
