import { NextResponse, type NextRequest } from "next/server";

import { eq } from "drizzle-orm";

import { db } from "@/db";
import { teacherAvailability, teachers } from "@/db/schema";
import { errorMessage, fail, readJson } from "@/lib/api";
import { ensureSchool, listShiftsWithPeriods } from "@/lib/data";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ token: string }> };

async function byToken(token: string) {
  const [teacher] = await db.select().from(teachers).where(eq(teachers.portalToken, token)).limit(1);
  return teacher ?? null;
}

export async function GET(_req: NextRequest, ctx: Ctx) {
  try {
    const { token } = await ctx.params;
    const teacher = await byToken(token);
    if (!teacher) return fail("Link de acesso inválido ou expirado", 404);

    const [school, shiftList, availability] = await Promise.all([
      ensureSchool(),
      listShiftsWithPeriods(),
      db.select().from(teacherAvailability).where(eq(teacherAvailability.teacherId, teacher.id)),
    ]);

    return NextResponse.json({
      schoolName: school.name,
      year: school.year,
      weekdays: (school.weekdays as number[]) ?? [2, 3, 4, 5, 6],
      teacher: {
        id: teacher.id,
        name: teacher.name,
        email: teacher.email,
        whatsapp: teacher.whatsapp,
        color: teacher.color,
        maxHoursPerDay: teacher.maxHoursPerDay,
        availabilityUpdatedAt: teacher.availabilityUpdatedAt,
      },
      shifts: shiftList.map((s) => ({
        id: s.id,
        name: s.name,
        color: s.color,
        periods: s.periods.map((p) => ({
          id: p.id,
          periodIndex: p.periodIndex,
          startTime: p.startTime,
          endTime: p.endTime,
          isBreak: p.isBreak,
        })),
      })),
      availability: availability.map((a) => ({
        weekday: a.weekday,
        periodId: a.periodId,
        available: a.available,
      })),
    });
  } catch (error) {
    return fail(errorMessage(error), 500);
  }
}

export async function POST(req: NextRequest, ctx: Ctx) {
  try {
    const { token } = await ctx.params;
    const teacher = await byToken(token);
    if (!teacher) return fail("Link de acesso inválido ou expirado", 404);

    const data = await readJson<{ availability?: { weekday: number; periodId: number; available: boolean }[] }>(req);
    const items = Array.isArray(data.availability) ? data.availability : [];

    await db.delete(teacherAvailability).where(eq(teacherAvailability.teacherId, teacher.id));
    const rows = items
      .filter((a) => Number.isFinite(a.weekday) && Number.isFinite(a.periodId))
      .map((a) => ({
        teacherId: teacher.id,
        weekday: Number(a.weekday),
        periodId: Number(a.periodId),
        available: Boolean(a.available),
      }));
    if (rows.length) await db.insert(teacherAvailability).values(rows);

    const [updated] = await db
      .update(teachers)
      .set({ availabilityUpdatedAt: new Date() })
      .where(eq(teachers.id, teacher.id))
      .returning();

    return NextResponse.json({
      ok: true,
      saved: rows.filter((r) => r.available).length,
      availabilityUpdatedAt: updated.availabilityUpdatedAt,
    });
  } catch (error) {
    return fail(errorMessage(error), 500);
  }
}
