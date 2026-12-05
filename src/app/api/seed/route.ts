import { randomUUID } from "node:crypto";

import { NextResponse, type NextRequest } from "next/server";

import { eq } from "drizzle-orm";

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
import { errorMessage, fail } from "@/lib/api";
import { ensureSchool } from "@/lib/data";
import { DEFAULT_HAF_TABLE } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const force = new URL(req.url).searchParams.get("force") === "1";
    const existingShifts = await db.select({ id: shifts.id }).from(shifts).limit(1);

    if (existingShifts.length > 0) {
      if (!force) return NextResponse.json({ ok: true, skipped: true, reason: "já existem dados cadastrados" });
      await db.delete(timetableSlots);
      await db.delete(sendLogs);
      await db.delete(timetables);
      await db.delete(lessonPlans);
      await db.delete(teacherAvailability);
      await db.delete(teachers);
      await db.delete(classes);
      await db.delete(subjects);
      await db.delete(rooms);
      await db.delete(siteDistances);
      await db.delete(sites);
      await db.delete(periods);
      await db.delete(shifts);
    }

    await ensureSchool();
    await db.update(schoolSettings).set({ name: "Escola Estadual Monteiro Lobato", year: "2026", hafTable: DEFAULT_HAF_TABLE });

    /* turnos e períodos */
    const [manha] = await db
      .insert(shifts)
      .values({ name: "Manhã", color: "#2563eb", sortOrder: 1 })
      .returning();
    const [tarde] = await db
      .insert(shifts)
      .values({ name: "Tarde", color: "#f59e0b", sortOrder: 2 })
      .returning();

    await db.insert(periods).values([
      { shiftId: manha.id, periodIndex: 1, startTime: "07:00", endTime: "07:50" },
      { shiftId: manha.id, periodIndex: 2, startTime: "07:50", endTime: "08:40" },
      { shiftId: manha.id, periodIndex: 3, startTime: "08:40", endTime: "09:30" },
      { shiftId: manha.id, periodIndex: 4, startTime: "09:30", endTime: "10:20" },
      { shiftId: manha.id, periodIndex: 5, startTime: "10:20", endTime: "10:50", isBreak: true },
      { shiftId: manha.id, periodIndex: 6, startTime: "10:50", endTime: "11:40" },
      { shiftId: manha.id, periodIndex: 7, startTime: "11:40", endTime: "12:30" },
      { shiftId: tarde.id, periodIndex: 1, startTime: "13:00", endTime: "13:50" },
      { shiftId: tarde.id, periodIndex: 2, startTime: "13:50", endTime: "14:40" },
      { shiftId: tarde.id, periodIndex: 3, startTime: "14:40", endTime: "15:30" },
      { shiftId: tarde.id, periodIndex: 4, startTime: "15:30", endTime: "16:00", isBreak: true },
      { shiftId: tarde.id, periodIndex: 5, startTime: "16:00", endTime: "16:50" },
      { shiftId: tarde.id, periodIndex: 6, startTime: "16:50", endTime: "17:40" },
    ]);

    /* sedes e deslocamento */
    const [central] = await db.insert(sites).values({ name: "Sede Central", address: "Rua das Flores, 120" }).returning();
    const [norte] = await db.insert(sites).values({ name: "Unidade Norte", address: "Av. Brasil, 2400" }).returning();
    await db.insert(siteDistances).values([
      { fromSiteId: central.id, toSiteId: norte.id, minutes: 25 },
      { fromSiteId: norte.id, toSiteId: central.id, minutes: 25 },
    ]);

    /* salas */
    const [sala1] = await db.insert(rooms).values({ name: "Sala 1", siteId: central.id, capacity: 35 }).returning();
    const [sala2] = await db.insert(rooms).values({ name: "Sala 2", siteId: central.id, capacity: 35 }).returning();
    const [sala3] = await db.insert(rooms).values({ name: "Sala 3", siteId: central.id, capacity: 35 }).returning();
    const [sala4] = await db.insert(rooms).values({ name: "Sala 4", siteId: central.id, capacity: 35 }).returning();
    const [labCentral] = await db
      .insert(rooms)
      .values({ name: "Laboratório Central", siteId: central.id, capacity: 30, roomType: "laboratorio" })
      .returning();
    const [quadra] = await db
      .insert(rooms)
      .values({ name: "Quadra Poliesportiva", siteId: central.id, capacity: 60, roomType: "quadra" })
      .returning();
    const [info] = await db
      .insert(rooms)
      .values({ name: "Sala Ambiente de Informática", siteId: central.id, capacity: 30, roomType: "sala_ambiente" })
      .returning();
    const [salaN1] = await db.insert(rooms).values({ name: "Sala Norte 1", siteId: norte.id, capacity: 35 }).returning();
    const [salaN2] = await db.insert(rooms).values({ name: "Sala Norte 2", siteId: norte.id, capacity: 35 }).returning();
    const [labNorte] = await db
      .insert(rooms)
      .values({ name: "Lab Norte", siteId: norte.id, capacity: 25, roomType: "laboratorio" })
      .returning();

    /* disciplinas */
    const subjectSeed = [
      { name: "Matemática", code: "MAT", color: "#2563eb", isHeavy: true, preferDouble: true, maxPerDay: 2 },
      { name: "Língua Portuguesa", code: "POR", color: "#7c3aed", isHeavy: true, preferDouble: true, maxPerDay: 2 },
      { name: "Ciências", code: "CIE", color: "#10b981", isHeavy: false, preferDouble: false, maxPerDay: 2 },
      { name: "História", code: "HIS", color: "#f59e0b", isHeavy: false, preferDouble: false, maxPerDay: 1 },
      { name: "Geografia", code: "GEO", color: "#0d9488", isHeavy: false, preferDouble: false, maxPerDay: 1 },
      { name: "Educação Física", code: "EDF", color: "#ef4444", isHeavy: false, preferDouble: true, maxPerDay: 2, roomType: "quadra" as const },
      { name: "Arte", code: "ART", color: "#ec4899", isHeavy: false, preferDouble: false, maxPerDay: 1 },
      { name: "Inglês", code: "ING", color: "#8b5cf6", isHeavy: false, preferDouble: false, maxPerDay: 1 },
      { name: "Física", code: "FIS", color: "#0ea5e9", isHeavy: true, preferDouble: true, maxPerDay: 2, roomType: "laboratorio" as const },
      { name: "Química", code: "QUI", color: "#14b8a6", isHeavy: false, preferDouble: true, maxPerDay: 2, roomType: "laboratorio" as const },
      { name: "Filosofia", code: "FIL", color: "#64748b", isHeavy: false, preferDouble: false, maxPerDay: 1 },
      { name: "Informática", code: "INF", color: "#f97316", isHeavy: false, preferDouble: true, maxPerDay: 2, roomType: "sala_ambiente" as const },
    ];
    const subjectRows: Record<string, number> = {};
    for (const s of subjectSeed) {
      const [row] = await db
        .insert(subjects)
        .values({
          name: s.name,
          code: s.code,
          color: s.color,
          isHeavy: s.isHeavy,
          preferDouble: s.preferDouble,
          maxPerDay: s.maxPerDay,
          lessonsTotal: 0,
          asyncLessons: 0,
          classId: null,
          roomType: "roomType" in s ? (s.roomType as never) : null,
        })
        .returning();
      subjectRows[s.code] = row.id;
    }

    /* professores */
    const teacherSeed = [
      { name: "Ana Paula Ribeiro", email: "ana.ribeiro@escola.edu.br", whatsapp: "11987654321", color: "#2563eb", maxHoursPerDay: 6, maxHoursPerWeek: 24 },
      { name: "Carlos Eduardo Souza", email: "carlos.souza@escola.edu.br", whatsapp: "11976543210", color: "#7c3aed", maxHoursPerDay: 6, maxHoursPerWeek: 22 },
      { name: "Mariana Costa", email: "mariana.costa@escola.edu.br", whatsapp: "21987654321", color: "#10b981", maxHoursPerDay: 6, maxHoursPerWeek: 24 },
      { name: "João Pedro Alves", email: "joao.alves@escola.edu.br", whatsapp: "21976543210", color: "#f59e0b", maxHoursPerDay: 6, maxHoursPerWeek: 20 },
      { name: "Fernanda Lima", email: "fernanda.lima@escola.edu.br", whatsapp: "31987654321", color: "#ef4444", maxHoursPerDay: 5, maxHoursPerWeek: 16 },
      { name: "Ricardo Mendes", email: "ricardo.mendes@escola.edu.br", whatsapp: "31976543210", color: "#0ea5e9", maxHoursPerDay: 6, maxHoursPerWeek: 24 },
      { name: "Patrícia Nunes", email: "patricia.nunes@escola.edu.br", whatsapp: "41987654321", color: "#ec4899", maxHoursPerDay: 4, maxHoursPerWeek: 14 },
      { name: "Bruno Tavares", email: "bruno.tavares@escola.edu.br", whatsapp: "41976543210", color: "#14b8a6", maxHoursPerDay: 6, maxHoursPerWeek: 26 },
      { name: "Juliana Freitas", email: "juliana.freitas@escola.edu.br", whatsapp: "51987654321", color: "#8b5cf6", maxHoursPerDay: 5, maxHoursPerWeek: 18 },
      { name: "Diego Martins", email: "diego.martins@escola.edu.br", whatsapp: "51976543210", color: "#f97316", maxHoursPerDay: 5, maxHoursPerWeek: 16, siteId: norte.id },
    ];
    const teacherRows: Record<string, number> = {};
    for (const t of teacherSeed) {
      const [row] = await db
        .insert(teachers)
        .values({
          name: t.name,
          email: t.email,
          whatsapp: t.whatsapp,
          color: t.color,
          maxHoursPerDay: t.maxHoursPerDay,
          maxHoursPerWeek: t.maxHoursPerWeek,
          portalToken: randomUUID(),
          siteId: "siteId" in t ? (t.siteId as number) : central.id,
        })
        .returning();
      teacherRows[t.name] = row.id;
    }
    const t = (name: string) => teacherRows[name];

    /* turmas */
    const classSeed = [
      { name: "6º Ano A", yearLevel: "6º Ano", shiftId: manha.id, siteId: central.id, size: 32, defaultRoomId: sala1.id },
      { name: "7º Ano A", yearLevel: "7º Ano", shiftId: manha.id, siteId: central.id, size: 33, defaultRoomId: sala2.id },
      { name: "8º Ano A", yearLevel: "8º Ano", shiftId: manha.id, siteId: central.id, size: 30, defaultRoomId: sala3.id },
      { name: "9º Ano A", yearLevel: "9º Ano", shiftId: manha.id, siteId: central.id, size: 31, defaultRoomId: sala4.id },
      { name: "1º EM A", yearLevel: "1º Ano EM", shiftId: tarde.id, siteId: central.id, size: 34, defaultRoomId: sala1.id },
      { name: "2º EM A", yearLevel: "2º Ano EM", shiftId: tarde.id, siteId: norte.id, size: 28, defaultRoomId: salaN1.id },
    ];
    const classRows: Record<string, number> = {};
    for (const c of classSeed) {
      const [row] = await db.insert(classes).values(c).returning();
      classRows[c.name] = row.id;
    }

    /* plano de aulas (turma → disciplina → professor → carga semanal) */
    const fundamental: [string, string, number][] = [
      ["Matemática", "Ana Paula Ribeiro", 4],
      ["Língua Portuguesa", "Mariana Costa", 4],
      ["Ciências", "Ricardo Mendes", 2],
      ["História", "João Pedro Alves", 2],
      ["Geografia", "João Pedro Alves", 2],
      ["Educação Física", "Fernanda Lima", 2],
      ["Arte", "Patrícia Nunes", 1],
      ["Inglês", "Juliana Freitas", 2],
      ["Informática", "Diego Martins", 2],
    ];
    const medio: [string, string, number][] = [
      ["Matemática", "Carlos Eduardo Souza", 4],
      ["Língua Portuguesa", "Mariana Costa", 3],
      ["Física", "Bruno Tavares", 3],
      ["Química", "Bruno Tavares", 2],
      ["História", "João Pedro Alves", 2],
      ["Geografia", "Patrícia Nunes", 2],
      ["Educação Física", "Fernanda Lima", 2],
      ["Filosofia", "Juliana Freitas", 1],
      ["Inglês", "Juliana Freitas", 2],
      ["Informática", "Diego Martins", 2],
    ];

    for (const className of ["6º Ano A", "7º Ano A", "8º Ano A", "9º Ano A"]) {
      for (const [subjectName, teacherName, periodsPerWeek] of fundamental) {
        await db.insert(lessonPlans).values({
          classId: classRows[className],
          subjectId: subjectRows[subjectCode(subjectName, subjectSeed)],
          teacherId: t(teacherName),
          periodsPerWeek,
          maxPerDay: 2,
          preferDouble: ["Matemática", "Língua Portuguesa"].includes(subjectName),
          doubleCount: ["Matemática", "Língua Portuguesa"].includes(subjectName) ? 1 : 0,
          doubleWeekday: null,
          isAsync: false,
        });
      }
    }
    for (const className of ["1º EM A", "2º EM A"]) {
      for (const [subjectName, teacherName, periodsPerWeek] of medio) {
        await db.insert(lessonPlans).values({
          classId: classRows[className],
          subjectId: subjectRows[subjectCode(subjectName, subjectSeed)],
          teacherId: t(teacherName),
          periodsPerWeek,
          maxPerDay: 2,
          preferDouble: ["Matemática", "Física", "Química"].includes(subjectName),
          doubleCount: ["Matemática", "Física", "Química"].includes(subjectName) ? 1 : 0,
          doubleWeekday: null,
          isAsync: false,
        });
      }
    }

    /* disponibilidade de exemplo para dois professores */
    const manhaPeriods = await db.select().from(periods).where(eq(periods.shiftId, manha.id));
    const unavailable: [string, number, number[]][] = [
      ["Mariana Costa", 4, [1, 2]], // quarta: não pode 1ª e 2ª (outra escola)
      ["Bruno Tavares", 6, [6, 7]],  // sexta: não pode 6ª e 7ª
    ];
    const availabilityRows: (typeof teacherAvailability.$inferInsert)[] = [];
    for (const [teacherName, weekday, blocked] of unavailable) {
      const teacherId = t(teacherName);
      for (const p of manhaPeriods) {
        if (blocked.includes(p.periodIndex)) {
          availabilityRows.push({ teacherId, weekday, periodId: p.id, available: false });
        }
      }
    }
    if (availabilityRows.length) await db.insert(teacherAvailability).values(availabilityRows);
    for (const [teacherName] of unavailable) {
      await db.update(teachers).set({ availabilityUpdatedAt: new Date() }).where(eq(teachers.id, t(teacherName)));
    }

    void labCentral;
    void info;
    void salaN2;
    void labNorte;

    return NextResponse.json({ ok: true, created: { shifts: 2, classes: classSeed.length, subjects: subjectSeed.length, teachers: teacherSeed.length } });
  } catch (error) {
    return fail(errorMessage(error), 500);
  }
}

function subjectCode(name: string, seed: { name: string; code: string }[]) {
  return seed.find((s) => s.name === name)?.code ?? name;
}
