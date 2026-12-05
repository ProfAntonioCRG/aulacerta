import { NextResponse, type NextRequest } from "next/server";

import { asc, eq } from "drizzle-orm";

import { db } from "@/db";
import { classes, lessonPlans, subjects } from "@/db/schema";
import { bool, errorMessage, fail, hexColor, num, readJson, reqStr, str } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rows = await db
      .select({
        id: subjects.id,
        name: subjects.name,
        code: subjects.code,
        classId: subjects.classId,
        className: classes.name,
        lessonsTotal: subjects.lessonsTotal,
        asyncLessons: subjects.asyncLessons,
        color: subjects.color,
        isHeavy: subjects.isHeavy,
        maxPerDay: subjects.maxPerDay,
        preferDouble: subjects.preferDouble,
        isAsync: subjects.isAsync,
        roomType: subjects.roomType,
      })
      .from(subjects)
      .leftJoin(classes, eq(subjects.classId, classes.id))
      .orderBy(asc(classes.name), asc(subjects.name));
    const plans = await db.select({ subjectId: lessonPlans.subjectId, id: lessonPlans.id }).from(lessonPlans);
    const usage = new Map<number, number>();
    for (const p of plans) usage.set(p.subjectId, (usage.get(p.subjectId) ?? 0) + 1);
    return NextResponse.json(rows.map((r) => ({ ...r, usage: usage.get(r.id) ?? 0 })));
  } catch (error) {
    return fail(errorMessage(error), 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const data = await readJson<Record<string, unknown>>(req);
    const name = reqStr(data.name, "nome da disciplina");
    const lessonsTotal = Math.max(0, num(data.lessonsTotal, num(data.quantity, 0)));
    const asyncLessons = Math.max(0, Math.min(lessonsTotal, num(data.asyncLessons, 0)));
    const [row] = await db
      .insert(subjects)
      .values({
        name,
        code: str(data.code),
        classId: data.classId ? num(data.classId, 0) || null : null,
        lessonsTotal,
        asyncLessons,
        color: hexColor(data.color, "#2563eb"),
        isHeavy: bool(data.isHeavy),
        maxPerDay: Math.max(1, Math.min(6, num(data.maxPerDay, 2))),
        preferDouble: bool(data.preferDouble),
        isAsync: asyncLessons > 0,
        roomType: (str(data.roomType) as "sala_aula" | "laboratorio" | "sala_ambiente" | "quadra" | "auditorio" | "biblioteca" | "outro" | null) ?? null,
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
    const name = str(data.name);
    if (name) patch.name = name;
    if (data.code !== undefined) patch.code = str(data.code);
    if (data.classId !== undefined) patch.classId = data.classId ? num(data.classId, 0) || null : null;
    if (data.lessonsTotal !== undefined || data.quantity !== undefined) {
      patch.lessonsTotal = Math.max(0, num(data.lessonsTotal ?? data.quantity, 0));
    }
    if (data.asyncLessons !== undefined) {
      const asyncLessons = Math.max(0, num(data.asyncLessons, 0));
      patch.asyncLessons = asyncLessons;
      patch.isAsync = asyncLessons > 0;
    }
    if (data.color !== undefined) patch.color = hexColor(data.color, "#2563eb");
    if (data.isHeavy !== undefined) patch.isHeavy = bool(data.isHeavy);
    if (data.preferDouble !== undefined) patch.preferDouble = bool(data.preferDouble);
    if (data.maxPerDay !== undefined) patch.maxPerDay = Math.max(1, Math.min(6, num(data.maxPerDay, 2)));
    if (data.roomType !== undefined) patch.roomType = str(data.roomType);
    const [row] = await db.update(subjects).set(patch).where(eq(subjects.id, id)).returning();
    if (!row) return fail("Disciplina não encontrada", 404);
    return NextResponse.json(row);
  } catch (error) {
    return fail(errorMessage(error), 500);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const id = num(new URL(req.url).searchParams.get("id"), 0);
    if (!id) return fail("id inválido");
    await db.delete(lessonPlans).where(eq(lessonPlans.subjectId, id));
    await db.delete(subjects).where(eq(subjects.id, id));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return fail(errorMessage(error), 500);
  }
}
