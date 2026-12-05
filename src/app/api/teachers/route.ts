import { randomUUID } from "node:crypto";

import { NextResponse, type NextRequest } from "next/server";

import { asc, count, eq } from "drizzle-orm";

import { db } from "@/db";
import { teacherAvailability, teachers } from "@/db/schema";
import { errorMessage, fail, hexColor, num, readJson, reqStr, str } from "@/lib/api";

export const dynamic = "force-dynamic";

const PALETTE = ["#0ea5e9", "#8b5cf6", "#f59e0b", "#10b981", "#ef4444", "#ec4899", "#14b8a6", "#f97316"];

export async function GET() {
  try {
    const rows = await db.select().from(teachers).orderBy(asc(teachers.name));
    const availability = await db
      .select({ teacherId: teacherAvailability.teacherId, total: count() })
      .from(teacherAvailability)
      .where(eq(teacherAvailability.available, true))
      .groupBy(teacherAvailability.teacherId);
    const map = new Map(availability.map((a) => [a.teacherId, a.total]));
    return NextResponse.json(
      rows.map((r, i) => ({
        ...r,
        availableSlots: map.get(r.id) ?? 0,
        color: r.color || PALETTE[i % PALETTE.length],
      })),
    );
  } catch (error) {
    return fail(errorMessage(error), 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const data = await readJson<Record<string, unknown>>(req);
    const name = reqStr(data.name, "nome do professor");
    const [row] = await db
      .insert(teachers)
      .values({
        name,
        email: str(data.email),
        whatsapp: str(data.whatsapp),
        color: hexColor(data.color, PALETTE[0]),
        siteId: data.siteId ? num(data.siteId, 0) || null : null,
        maxHoursPerDay: Math.max(1, Math.min(12, num(data.maxHoursPerDay, 6))),
        maxHoursPerWeek: Math.max(1, Math.min(40, num(data.maxHoursPerWeek, 24))),
        portalToken: randomUUID(),
      })
      .returning();
    return NextResponse.json(row, { status: 201 });
  } catch (error) {
    return fail(errorMessage(error), 500);
  }
}
