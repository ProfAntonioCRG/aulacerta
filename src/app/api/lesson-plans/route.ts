import { NextResponse, type NextRequest } from "next/server";

import { asc, eq } from "drizzle-orm";

import { db } from "@/db";
import { classes, lessonPlans, rooms, subjects, teachers } from "@/db/schema";
import { bool, errorMessage, fail, num, readJson, reqStr } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rows = await db
      .select({
        id: lessonPlans.id,
        classId: lessonPlans.classId,
        className: classes.name,
        subjectId: lessonPlans.subjectId,
        subjectName: subjects.name,
        subjectColor: subjects.color,
        teacherId: lessonPlans.teacherId,
        teacherName: teachers.name,
        roomId: lessonPlans.roomId,
        roomName: rooms.name,
        periodsPerWeek: lessonPlans.periodsPerWeek,
        maxPerDay: lessonPlans.maxPerDay,
        preferDouble: lessonPlans.preferDouble,
        doubleCount: lessonPlans.doubleCount,
        doubleWeekday: lessonPlans.doubleWeekday,
        isAsync: lessonPlans.isAsync,
        locked: lessonPlans.locked,
      })
      .from(lessonPlans)
      .leftJoin(classes, eq(lessonPlans.classId, classes.id))
      .leftJoin(subjects, eq(lessonPlans.subjectId, subjects.id))
      .leftJoin(teachers, eq(lessonPlans.teacherId, teachers.id))
      .leftJoin(rooms, eq(lessonPlans.roomId, rooms.id))
      .orderBy(asc(classes.name), asc(subjects.name));
    return NextResponse.json(rows);
  } catch (error) {
    return fail(errorMessage(error), 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const data = await readJson<Record<string, unknown>>(req);
    const classId = num(data.classId, 0);
    const subjectId = num(data.subjectId, 0);
    if (!classId || !subjectId) return fail("Turma e disciplina são obrigatórias");
    const periodsPerWeek = Math.max(1, Math.min(20, num(data.periodsPerWeek, 2)));
    const teacherId = data.teacherId ? num(data.teacherId, 0) || null : null;
    const roomId = data.roomId ? num(data.roomId, 0) || null : null;

    const [row] = await db
      .insert(lessonPlans)
      .values({
        classId,
        subjectId,
        teacherId,
        roomId,
        periodsPerWeek,
        maxPerDay: Math.max(1, Math.min(6, num(data.maxPerDay, 2))),
        preferDouble: bool(data.preferDouble) || num(data.doubleCount, 0) > 0,
        doubleCount: Math.max(0, num(data.doubleCount, 0)),
        doubleWeekday: data.doubleWeekday ? num(data.doubleWeekday, 0) || null : null,
        isAsync: bool(data.isAsync),
        locked: bool(data.locked),
      })
      .returning();
    return NextResponse.json(row, { status: 201 });
  } catch (error) {
    return fail(errorMessage(error), 500);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const id = num(new URL(req.url).searchParams.get("id"), 0);
    if (!id) return fail("id inválido");
    const data = await readJson<Record<string, unknown>>(req);
    const patch: Record<string, unknown> = {};
    if (data.teacherId !== undefined) patch.teacherId = data.teacherId ? num(data.teacherId, 0) || null : null;
    if (data.roomId !== undefined) patch.roomId = data.roomId ? num(data.roomId, 0) || null : null;
    if (data.periodsPerWeek !== undefined)
      patch.periodsPerWeek = Math.max(1, Math.min(20, num(data.periodsPerWeek, 2)));
    if (data.maxPerDay !== undefined) patch.maxPerDay = Math.max(1, Math.min(6, num(data.maxPerDay, 2)));
    if (data.preferDouble !== undefined) patch.preferDouble = bool(data.preferDouble);
    if (data.doubleCount !== undefined) {
      const dc = Math.max(0, num(data.doubleCount, 0));
      patch.doubleCount = dc;
      if (dc > 0) patch.preferDouble = true;
    }
    if (data.doubleWeekday !== undefined) patch.doubleWeekday = data.doubleWeekday ? num(data.doubleWeekday, 0) || null : null;
    if (data.isAsync !== undefined) patch.isAsync = bool(data.isAsync);
    if (data.locked !== undefined) patch.locked = bool(data.locked);
    const [row] = await db.update(lessonPlans).set(patch).where(eq(lessonPlans.id, id)).returning();
    if (!row) return fail("Registro não encontrado", 404);
    return NextResponse.json(row);
  } catch (error) {
    return fail(errorMessage(error), 500);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const id = num(new URL(req.url).searchParams.get("id"), 0);
    if (!id) return fail("id inválido");
    await db.delete(lessonPlans).where(eq(lessonPlans.id, id));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return fail(errorMessage(error), 500);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const data = await readJson<{ items?: Record<string, unknown>[] }>(req);
    const items = Array.isArray(data.items) ? data.items : [];
    for (const item of items) {
      const id = num(item.id, 0);
      if (!id) continue;
      await db
        .update(lessonPlans)
        .set({
          teacherId: item.teacherId ? num(item.teacherId, 0) || null : null,
          periodsPerWeek: Math.max(1, num(item.periodsPerWeek, 2)),
        })
        .where(eq(lessonPlans.id, id));
    }
    return NextResponse.json({ ok: true, updated: items.length });
  } catch (error) {
    return fail(errorMessage(error), 500);
  }
}


