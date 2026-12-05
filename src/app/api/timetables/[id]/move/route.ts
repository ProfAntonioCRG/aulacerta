import { NextResponse, type NextRequest } from "next/server";

import { eq } from "drizzle-orm";

import { db } from "@/db";
import { periods, timetableSlots } from "@/db/schema";
import { errorMessage, fail, num, readJson } from "@/lib/api";
import { loadTimetableBundle } from "@/lib/data";
import { buildView, type ViewSlot } from "@/lib/timetable-view";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Ajuste manual da grade: move uma aula para outro dia/período,
 * respeitando as restrições rígidas (zero conflitos).
 */
export async function POST(req: NextRequest, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const timetableId = Number(id);
    const bundle = await loadTimetableBundle(timetableId);
    if (!bundle) return fail("Grade não encontrada", 404);

    const data = await readJson<Record<string, unknown>>(req);
    const slotId = num(data.slotId, 0);
    const weekday = num(data.weekday, 0);
    const periodIndex = num(data.periodIndex, 0);
    if (!slotId || !weekday || !periodIndex) return fail("Parâmetros inválidos");

    const view = buildView(bundle, bundle.timetable.status === "rascunho" ? [2, 3, 4, 5, 6] : [2, 3, 4, 5, 6]);
    const slot = view.slots.find((s) => s.id === slotId);
    if (!slot) return fail("Aula não encontrada", 404);
    if (slot.slotKind !== "aula" || slot.classId == null) return fail("Apenas aulas regulares podem ser movidas na grade da turma", 400);

    const cls = view.classes.find((c) => c.id === slot.classId);
    const shift = view.shifts.find((s) => s.id === cls?.shiftId);
    const target = shift?.periods.find((p) => p.periodIndex === periodIndex);
    if (!target || target.isBreak) return fail("Período inválido para esta turma");

    const key = (s: ViewSlot) => `${s.weekday}|${s.periodId}`;
    const others = view.slots.filter((s) => s.id !== slotId);

    const classConflict = others.some((s) => s.slotKind === "aula" && s.classId === slot.classId && key(s) === `${weekday}|${target.id}`);
    if (classConflict) return fail("A turma já possui aula neste horário", 409);
    if (slot.teacherId != null) {
      const teacherConflict = others.some(
        (s) => s.teacherId === slot.teacherId && key(s) === `${weekday}|${target.id}`,
      );
      if (teacherConflict) return fail("O professor já possui aula neste horário", 409);
    }
    if (slot.roomId != null) {
      const roomConflict = others.some(
        (s) => s.roomId === slot.roomId && key(s) === `${weekday}|${target.id}`,
      );
      if (roomConflict) return fail("A sala já está ocupada neste horário", 409);
    }

    const [updated] = await db
      .update(timetableSlots)
      .set({ weekday, periodId: target.id, periodIndex, groupId: null })
      .where(eq(timetableSlots.id, slotId))
      .returning();

    void periods;
    return NextResponse.json({ ok: true, slot: updated });
  } catch (error) {
    return fail(errorMessage(error), 500);
  }
}
