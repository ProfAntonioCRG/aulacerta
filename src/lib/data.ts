import { asc, eq } from "drizzle-orm";

import { db } from "@/db";
import {
  classes,
  lessonPlans,
  periods,
  rooms,
  schoolSettings,
  sendLogs,
  shifts,
  siteDistances,
  sites,
  subjects,
  teacherAvailability,
  teachers,
  timetableSlots,
  timetables,
} from "@/db/schema";
import {
  DEFAULT_ENGINE,
  DEFAULT_HAF_TABLE,
  DEFAULT_WEIGHTS,
  type ClassLite,
  type EngineOptions,
  type LessonPlanLite,
  type PeriodLite,
  type RoomLite,
  type SchedulerInput,
  type SubjectLite,
  type TeacherLite,
  type Weights,
} from "@/lib/types";

export async function ensureSchool() {
  const existing = await db.select().from(schoolSettings).limit(1);
  if (existing[0]) {
    const haf = (existing[0].hafTable as { regency: number; haf: number }[] | null) ?? [];
    return {
      ...existing[0],
      weights: { ...DEFAULT_WEIGHTS, ...(existing[0].weights ?? {}) },
      engine: { ...DEFAULT_ENGINE, ...(existing[0].engine ?? {}) },
      hafTable: haf.length ? haf : DEFAULT_HAF_TABLE,
    };
  }
  const [row] = await db
    .insert(schoolSettings)
    .values({ weights: DEFAULT_WEIGHTS, engine: DEFAULT_ENGINE, hafTable: DEFAULT_HAF_TABLE })
    .returning();
  return { ...row, weights: DEFAULT_WEIGHTS, engine: DEFAULT_ENGINE, hafTable: DEFAULT_HAF_TABLE };
}

export async function getSchool() {
  return ensureSchool();
}

export type SchoolRow = Awaited<ReturnType<typeof ensureSchool>>;

export async function listShiftsWithPeriods() {
  const [shiftRows, periodRows] = await Promise.all([
    db.select().from(shifts).orderBy(asc(shifts.sortOrder), asc(shifts.id)),
    db.select().from(periods).orderBy(asc(periods.periodIndex)),
  ]);
  return shiftRows.map((s) => ({
    ...s,
    periods: periodRows.filter((p) => p.shiftId === s.id),
  }));
}

export async function getSchedulerInput(): Promise<{
  input: SchedulerInput;
  weights: Weights;
  engine: EngineOptions;
  school: SchoolRow;
}> {
  const school = await ensureSchool();
  const [shiftRows, periodRows, siteRows, distanceRows, roomRows, teacherRows, availRows, classRows, subjectRows, planRows] =
    await Promise.all([
      db.select().from(shifts),
      db.select().from(periods).orderBy(asc(periods.periodIndex)),
      db.select().from(sites),
      db.select().from(siteDistances),
      db.select().from(rooms),
      db.select().from(teachers),
      db.select().from(teacherAvailability),
      db.select().from(classes),
      db.select().from(subjects),
      db.select().from(lessonPlans),
    ]);

  void shiftRows;

  const input: SchedulerInput = {
    weekdays: (school.weekdays as number[]) ?? [2, 3, 4, 5, 6],
    periods: periodRows.map<PeriodLite>((p) => ({
      id: p.id,
      shiftId: p.shiftId,
      periodIndex: p.periodIndex,
      startTime: p.startTime,
      endTime: p.endTime,
      isBreak: p.isBreak,
    })),
    sites: siteRows.map((s) => ({ id: s.id, name: s.name })),
    distances: distanceRows.map((d) => ({ from: d.fromSiteId, to: d.toSiteId, minutes: d.minutes })),
    rooms: roomRows.map<RoomLite>((r) => ({
      id: r.id,
      name: r.name,
      siteId: r.siteId,
      capacity: r.capacity,
      roomType: r.roomType,
    })),
    teachers: teacherRows.map<TeacherLite>((t) => ({
      id: t.id,
      name: t.name,
      maxHoursPerDay: t.maxHoursPerDay,
      maxHoursPerWeek: t.maxHoursPerWeek,
      siteId: t.siteId,
    })),
    availability: availRows.map((a) => ({
      teacherId: a.teacherId,
      weekday: a.weekday,
      periodId: a.periodId,
      available: a.available,
    })),
    classes: classRows.map<ClassLite>((c) => ({
      id: c.id,
      name: c.name,
      shiftId: c.shiftId,
      siteId: c.siteId,
      size: c.size,
      defaultRoomId: c.defaultRoomId,
    })),
    subjects: subjectRows.map<SubjectLite>((s) => ({
      id: s.id,
      name: s.name,
      code: s.code,
      color: s.color,
      isHeavy: s.isHeavy,
      maxPerDay: s.maxPerDay,
      preferDouble: s.preferDouble,
      roomType: s.roomType,
    })),
    lessonPlans: planRows.map<LessonPlanLite>((p) => ({
      id: p.id,
      classId: p.classId,
      subjectId: p.subjectId,
      teacherId: p.teacherId,
      roomId: p.roomId,
      periodsPerWeek: p.periodsPerWeek,
      maxPerDay: (p as { maxPerDay?: number }).maxPerDay ?? 2,
      preferDouble: p.preferDouble,
      doubleCount: (p as { doubleCount?: number }).doubleCount ?? 0,
      doubleWeekday: (p as { doubleWeekday?: number | null }).doubleWeekday ?? null,
      isAsync: (p as { isAsync?: boolean }).isAsync ?? false,
    })),
    weights: { ...DEFAULT_WEIGHTS, ...(school.weights ?? {}) },
  };

  return {
    input,
    weights: input.weights,
    engine: { ...DEFAULT_ENGINE, ...(school.engine ?? {}) },
    school,
  };
}

export async function loadTimetableBundle(id: number) {
  const [timetable] = await db.select().from(timetables).where(eq(timetables.id, id)).limit(1);
  if (!timetable) return null;
  const [slotRows, classRows, teacherRows, subjectRows, roomRows, periodRows, shiftRows, planRows, siteRows, logRows] =
    await Promise.all([
      db.select().from(timetableSlots).where(eq(timetableSlots.timetableId, id)),
      db.select().from(classes),
      db.select().from(teachers),
      db.select().from(subjects),
      db.select().from(rooms),
      db.select().from(periods).orderBy(asc(periods.periodIndex)),
      db.select().from(shifts),
      db.select().from(lessonPlans),
      db.select().from(sites),
      db.select().from(sendLogs).where(eq(sendLogs.timetableId, id)),
    ]);

  return {
    timetable,
    slots: slotRows,
    classes: classRows,
    teachers: teacherRows,
    subjects: subjectRows,
    rooms: roomRows,
    periods: periodRows,
    shifts: shiftRows,
    lessonPlans: planRows,
    sites: siteRows,
    sendLogs: logRows,
  };
}

export type TimetableBundle = NonNullable<Awaited<ReturnType<typeof loadTimetableBundle>>>;
