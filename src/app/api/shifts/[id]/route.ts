import { NextResponse, type NextRequest } from "next/server";

import { eq } from "drizzle-orm";

import { db } from "@/db";
import { classes, periods, shifts } from "@/db/schema";
import { errorMessage, fail, hexColor, num, readJson, str } from "@/lib/api";
import { listShiftsWithPeriods } from "@/lib/data";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params;
  const all = await listShiftsWithPeriods();
  const found = all.find((s) => s.id === Number(id));
  if (!found) return fail("Turno não encontrado", 404);
  return NextResponse.json(found);
}

export async function PATCH(req: NextRequest, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const shiftId = Number(id);
    const data = await readJson<Record<string, unknown>>(req);
    const patch: Record<string, unknown> = {};
    const name = str(data.name);
    if (name) patch.name = name;
    if (data.color !== undefined) patch.color = hexColor(data.color, "#2563eb");
    if (data.sortOrder !== undefined) patch.sortOrder = num(data.sortOrder, 0);
    if (Object.keys(patch).length) {
      await db.update(shifts).set(patch).where(eq(shifts.id, shiftId));
    }

    if (Array.isArray(data.periods)) {
      const list = (data.periods as Record<string, unknown>[]).map((p, i) => ({
        shiftId,
        periodIndex: num(p.periodIndex, i + 1),
        startTime: String(p.startTime ?? "07:00"),
        endTime: String(p.endTime ?? "07:50"),
        isBreak: Boolean(p.isBreak),
      }));
      await db.delete(periods).where(eq(periods.shiftId, shiftId));
      if (list.length) await db.insert(periods).values(list);
    }

    const all = await listShiftsWithPeriods();
    return NextResponse.json(all.find((s) => s.id === shiftId) ?? null);
  } catch (error) {
    return fail(errorMessage(error), 500);
  }
}

export async function DELETE(_req: NextRequest, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const shiftId = Number(id);
    await db.update(classes).set({ shiftId: null }).where(eq(classes.shiftId, shiftId));
    await db.delete(shifts).where(eq(shifts.id, shiftId));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return fail(errorMessage(error), 500);
  }
}
