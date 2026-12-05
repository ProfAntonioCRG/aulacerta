import { NextResponse, type NextRequest } from "next/server";

import { eq } from "drizzle-orm";

import { db } from "@/db";
import { timetables } from "@/db/schema";
import { errorMessage, fail, readJson, str } from "@/lib/api";
import { ensureSchool, loadTimetableBundle } from "@/lib/data";
import { buildView } from "@/lib/timetable-view";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const bundle = await loadTimetableBundle(Number(id));
    if (!bundle) return fail("Grade não encontrada", 404);
    const school = await ensureSchool();
    return NextResponse.json(buildView(bundle, (school.weekdays as number[]) ?? [2, 3, 4, 5, 6]));
  } catch (error) {
    return fail(errorMessage(error), 500);
  }
}

export async function PATCH(req: NextRequest, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const data = await readJson<Record<string, unknown>>(req);
    const patch: Record<string, unknown> = {};
    const name = str(data.name);
    if (name) patch.name = name;
    const status = str(data.status);
    if (status && ["rascunho", "aprovada", "arquivada"].includes(status)) {
      patch.status = status as "rascunho" | "aprovada" | "arquivada";
      patch.approvedAt = status === "aprovada" ? new Date() : null;
    }
    const [row] = await db.update(timetables).set(patch).where(eq(timetables.id, Number(id))).returning();
    if (!row) return fail("Grade não encontrada", 404);
    return NextResponse.json(row);
  } catch (error) {
    return fail(errorMessage(error), 500);
  }
}
