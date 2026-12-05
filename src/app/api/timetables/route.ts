import { NextResponse, type NextRequest } from "next/server";

import { desc, eq } from "drizzle-orm";

import { db } from "@/db";
import { timetableSlots, timetables } from "@/db/schema";
import { errorMessage, fail, readJson, str } from "@/lib/api";
import { getSchedulerInput } from "@/lib/data";
import { generateTimetable } from "@/lib/scheduler";
import { DEFAULT_HAF_TABLE, DEFAULT_WEIGHTS, type Weights } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  try {
    const rows = await db.select().from(timetables).orderBy(desc(timetables.id));
    const counts = await db
      .select({ timetableId: timetableSlots.timetableId, id: timetableSlots.id })
      .from(timetableSlots);
    const perTimetable = new Map<number, number>();
    for (const c of counts) perTimetable.set(c.timetableId, (perTimetable.get(c.timetableId) ?? 0) + 1);
    return NextResponse.json(rows.map((r) => ({ ...r, slotCount: perTimetable.get(r.id) ?? 0 })));
  } catch (error) {
    return fail(errorMessage(error), 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const data = await readJson<Record<string, unknown>>(req);
    const { input, engine, school } = await getSchedulerInput();
    const weights: Weights = { ...DEFAULT_WEIGHTS, ...(input.weights ?? {}), ...((data.weights as Weights) ?? {}) };
    input.weights = weights;

    const hafTable = (school.hafTable as { regency: number; haf: number }[] | undefined)?.length
      ? (school.hafTable as { regency: number; haf: number }[])
      : DEFAULT_HAF_TABLE;

    const name = str(data.name) ?? `Grade ${new Date().toLocaleDateString("pt-BR")}`;
    const result = generateTimetable({ ...input, hafTable }, {
      restarts: Number(data.restarts ?? engine.restarts),
      iterations: Number(data.iterations ?? engine.iterations),
      seed: Number(data.seed ?? Math.floor(Math.random() * 100000) + 1),
      timeBudgetMs: Number(data.timeBudgetMs ?? engine.timeBudgetMs),
    });

    const [timetable] = await db
      .insert(timetables)
      .values({
        name,
        status: "rascunho",
        score: result.score,
        stats: result.stats as unknown as Record<string, unknown>,
        weights: weights as unknown as Record<string, number>,
      })
      .returning();

    if (result.slots.length) {
      const rows = result.slots.map((s) => ({
        timetableId: timetable.id,
        lessonPlanId: s.lessonPlanId,
        classId: s.classId,
        teacherId: s.teacherId,
        subjectId: s.subjectId,
        roomId: s.roomId,
        siteId: s.siteId,
        weekday: s.weekday,
        periodId: s.periodId,
        periodIndex: s.periodIndex,
        groupId: s.groupId,
        slotKind: s.slotKind,
        label: s.label,
      }));
      for (let i = 0; i < rows.length; i += 200) {
        await db.insert(timetableSlots).values(rows.slice(i, i + 200));
      }
    }

    return NextResponse.json({ timetable, result }, { status: 201 });
  } catch (error) {
    return fail(errorMessage(error), 500);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const id = Number(new URL(req.url).searchParams.get("id"));
    if (!id) return fail("id inválido");
    await db.delete(timetableSlots).where(eq(timetableSlots.timetableId, id));
    await db.delete(timetables).where(eq(timetables.id, id));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return fail(errorMessage(error), 500);
  }
}
