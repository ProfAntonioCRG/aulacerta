import { NextResponse, type NextRequest } from "next/server";

import { eq } from "drizzle-orm";

import { db } from "@/db";
import { teacherAvailability, teachers } from "@/db/schema";
import { errorMessage, fail, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const teacherId = Number(id);
    const [teacher] = await db.select().from(teachers).where(eq(teachers.id, teacherId)).limit(1);
    if (!teacher) return fail("Professor não encontrado", 404);
    const rows = await db.select().from(teacherAvailability).where(eq(teacherAvailability.teacherId, teacherId));
    return NextResponse.json({
      teacherId,
      availability: rows.map((r) => ({ weekday: r.weekday, periodId: r.periodId, available: r.available })),
    });
  } catch (error) {
    return fail(errorMessage(error), 500);
  }
}

export async function POST(req: NextRequest, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const teacherId = Number(id);
    const [teacher] = await db.select().from(teachers).where(eq(teachers.id, teacherId)).limit(1);
    if (!teacher) return fail("Professor não encontrado", 404);

    const data = await readJson<{ availability?: { weekday: number; periodId: number; available: boolean }[] }>(req);
    const items = Array.isArray(data.availability) ? data.availability : [];

    await db.delete(teacherAvailability).where(eq(teacherAvailability.teacherId, teacherId));
    const rows = items
      .filter((a) => Number.isFinite(a.weekday) && Number.isFinite(a.periodId))
      .map((a) => ({
        teacherId,
        weekday: Number(a.weekday),
        periodId: Number(a.periodId),
        available: Boolean(a.available),
      }));
    if (rows.length) await db.insert(teacherAvailability).values(rows);
    await db.update(teachers).set({ availabilityUpdatedAt: new Date() }).where(eq(teachers.id, teacherId));

    return NextResponse.json({ ok: true, saved: rows.filter((r) => r.available).length });
  } catch (error) {
    return fail(errorMessage(error), 500);
  }
}
