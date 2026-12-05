import { NextResponse, type NextRequest } from "next/server";

import { eq } from "drizzle-orm";

import { db } from "@/db";
import { lessonPlans, teacherAvailability, teachers } from "@/db/schema";
import { errorMessage, fail, hexColor, num, readJson, str } from "@/lib/api";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const teacherId = Number(id);
    const data = await readJson<Record<string, unknown>>(req);
    const patch: Record<string, unknown> = {};
    const name = str(data.name);
    if (name) patch.name = name;
    if (data.email !== undefined) patch.email = str(data.email);
    if (data.whatsapp !== undefined) patch.whatsapp = str(data.whatsapp);
    if (data.color !== undefined) patch.color = hexColor(data.color, "#0ea5e9");
    if (data.siteId !== undefined) patch.siteId = data.siteId ? num(data.siteId, 0) || null : null;
    if (data.maxHoursPerDay !== undefined) patch.maxHoursPerDay = Math.max(1, num(data.maxHoursPerDay, 6));
    if (data.maxHoursPerWeek !== undefined) patch.maxHoursPerWeek = Math.max(1, num(data.maxHoursPerWeek, 24));
    if (data.active !== undefined) patch.active = Boolean(data.active);

    const [row] = await db.update(teachers).set(patch).where(eq(teachers.id, teacherId)).returning();
    if (!row) return fail("Professor não encontrado", 404);
    return NextResponse.json(row);
  } catch (error) {
    return fail(errorMessage(error), 500);
  }
}

export async function DELETE(_req: NextRequest, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const teacherId = Number(id);
    await db.update(lessonPlans).set({ teacherId: null }).where(eq(lessonPlans.teacherId, teacherId));
    await db.delete(teacherAvailability).where(eq(teacherAvailability.teacherId, teacherId));
    await db.delete(teachers).where(eq(teachers.id, teacherId));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return fail(errorMessage(error), 500);
  }
}
