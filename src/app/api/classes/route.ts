import { NextResponse, type NextRequest } from "next/server";

import { asc, eq } from "drizzle-orm";

import { db } from "@/db";
import { classes, lessonPlans, rooms, shifts, sites } from "@/db/schema";
import { errorMessage, fail, num, readJson, reqStr, str } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rows = await db.select().from(classes).orderBy(asc(classes.name));
    const [shiftRows, siteRows, roomRows] = await Promise.all([
      db.select().from(shifts),
      db.select().from(sites),
      db.select().from(rooms),
    ]);
    const planCounts = await db
      .select({ classId: lessonPlans.classId, total: lessonPlans.id })
      .from(lessonPlans);
    const perClass = new Map<number, number>();
    for (const p of planCounts) perClass.set(p.classId, (perClass.get(p.classId) ?? 0) + 1);
    return NextResponse.json(
      rows.map((r) => ({
        ...r,
        shiftName: shiftRows.find((s) => s.id === r.shiftId)?.name ?? null,
        siteName: siteRows.find((s) => s.id === r.siteId)?.name ?? null,
        roomName: roomRows.find((x) => x.id === r.defaultRoomId)?.name ?? null,
        planCount: perClass.get(r.id) ?? 0,
      })),
    );
  } catch (error) {
    return fail(errorMessage(error), 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const data = await readJson<Record<string, unknown>>(req);
    const name = reqStr(data.name, "nome da turma");
    const [row] = await db
      .insert(classes)
      .values({
        name,
        yearLevel: str(data.yearLevel),
        shiftId: data.shiftId ? num(data.shiftId, 0) || null : null,
        siteId: data.siteId ? num(data.siteId, 0) || null : null,
        size: Math.max(1, num(data.size, 30)),
        defaultRoomId: data.defaultRoomId ? num(data.defaultRoomId, 0) || null : null,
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
    if (data.yearLevel !== undefined) patch.yearLevel = str(data.yearLevel);
    if (data.shiftId !== undefined) patch.shiftId = data.shiftId ? num(data.shiftId, 0) || null : null;
    if (data.siteId !== undefined) patch.siteId = data.siteId ? num(data.siteId, 0) || null : null;
    if (data.size !== undefined) patch.size = Math.max(1, num(data.size, 30));
    if (data.defaultRoomId !== undefined)
      patch.defaultRoomId = data.defaultRoomId ? num(data.defaultRoomId, 0) || null : null;
    const [row] = await db.update(classes).set(patch).where(eq(classes.id, id)).returning();
    if (!row) return fail("Turma não encontrada", 404);
    return NextResponse.json(row);
  } catch (error) {
    return fail(errorMessage(error), 500);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const id = num(new URL(req.url).searchParams.get("id"), 0);
    if (!id) return fail("id inválido");
    await db.delete(lessonPlans).where(eq(lessonPlans.classId, id));
    await db.delete(classes).where(eq(classes.id, id));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return fail(errorMessage(error), 500);
  }
}
