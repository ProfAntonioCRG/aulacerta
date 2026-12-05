import { NextResponse, type NextRequest } from "next/server";

import { db } from "@/db";
import { periods, shifts } from "@/db/schema";
import { errorMessage, fail, hexColor, num, readJson, reqStr } from "@/lib/api";
import { listShiftsWithPeriods } from "@/lib/data";

export const dynamic = "force-dynamic";

type PeriodInput = { periodIndex?: unknown; startTime?: unknown; endTime?: unknown; isBreak?: unknown };

function timeOk(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export async function GET() {
  try {
    return NextResponse.json(await listShiftsWithPeriods());
  } catch (error) {
    return fail(errorMessage(error), 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const data = await readJson<Record<string, unknown>>(req);
    const name = reqStr(data.name, "nome do turno");
    const color = hexColor(data.color, "#2563eb");
    const sortOrder = num(data.sortOrder, 0);

    const [shift] = await db
      .insert(shifts)
      .values({ name, color, sortOrder })
      .returning();

    const list = Array.isArray(data.periods) ? (data.periods as PeriodInput[]) : [];
    const rows = list
      .map((p, i) => ({
        shiftId: shift.id,
        periodIndex: num(p.periodIndex, i + 1),
        startTime: String(p.startTime ?? "07:00"),
        endTime: String(p.endTime ?? "07:50"),
        isBreak: Boolean(p.isBreak),
      }))
      .filter((p) => timeOk(p.startTime) && timeOk(p.endTime));
    if (rows.length) await db.insert(periods).values(rows);

    return NextResponse.json({ ...shift, periods: rows }, { status: 201 });
  } catch (error) {
    return fail(errorMessage(error), 500);
  }
}
