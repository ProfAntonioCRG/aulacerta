import { NextResponse, type NextRequest } from "next/server";

import { eq } from "drizzle-orm";

import { db } from "@/db";
import {
  classes,
  lessonPlans,
  rooms,
  schoolSettings,
  subjects,
  teachers,
  timetables,
} from "@/db/schema";
import { bool, errorMessage, fail, num, readJson, str } from "@/lib/api";
import { ensureSchool } from "@/lib/data";
import { DEFAULT_ENGINE, DEFAULT_HAF_TABLE, DEFAULT_WEIGHTS } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const school = await ensureSchool();
    const [t, c, s, r, lp, tt] = await Promise.all([
      db.select({ id: teachers.id }).from(teachers),
      db.select({ id: classes.id }).from(classes),
      db.select({ id: subjects.id }).from(subjects),
      db.select({ id: rooms.id }).from(rooms),
      db.select({ id: lessonPlans.id }).from(lessonPlans),
      db.select({ id: timetables.id }).from(timetables),
    ]);
    const haf = (school.hafTable as unknown[])?.length ? school.hafTable : DEFAULT_HAF_TABLE;
    return NextResponse.json({
      ...school,
      hafTable: haf,
      counts: {
        teachers: t.length,
        classes: c.length,
        subjects: s.length,
        rooms: r.length,
        lessonPlans: lp.length,
        timetables: tt.length,
      },
    });
  } catch (error) {
    return fail(errorMessage(error), 500);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const school = await ensureSchool();
    const data = await readJson<Record<string, unknown>>(req);

    const patch: Record<string, unknown> = { updatedAt: new Date() };
    const name = str(data.name);
    if (name) patch.name = name;
    const year = str(data.year);
    if (year) patch.year = year;
    if (data.weekdays !== undefined) {
      const days = Array.isArray(data.weekdays)
        ? (data.weekdays as unknown[]).map((d) => num(d, 0)).filter((d) => d >= 1 && d <= 7)
        : [];
      if (days.length) patch.weekdays = Array.from(new Set(days)).sort((a, b) => a - b);
    }
    if (data.notifyEmail !== undefined) patch.notifyEmail = str(data.notifyEmail);
    if (data.notifyWhatsapp !== undefined) patch.notifyWhatsapp = str(data.notifyWhatsapp);
    if (data.weights !== undefined && typeof data.weights === "object") {
      patch.weights = { ...DEFAULT_WEIGHTS, ...(data.weights as Record<string, number>) };
    }
    if (data.engine !== undefined && typeof data.engine === "object") {
      const engine = data.engine as Record<string, unknown>;
      patch.engine = {
        restarts: Math.max(1, Math.min(8, num(engine.restarts, DEFAULT_ENGINE.restarts))),
        iterations: Math.max(200, Math.min(20000, num(engine.iterations, DEFAULT_ENGINE.iterations))),
        seed: Math.max(1, num(engine.seed, DEFAULT_ENGINE.seed)),
        timeBudgetMs: Math.max(1000, Math.min(30000, num(engine.timeBudgetMs, DEFAULT_ENGINE.timeBudgetMs))),
      };
    }
    if (data.hafTable !== undefined && Array.isArray(data.hafTable)) {
      const table = (data.hafTable as { regency?: unknown; haf?: unknown }[])
        .map((r) => ({ regency: Math.max(0, Number(r.regency) || 0), haf: Math.max(0, Number(r.haf) || 0) }))
        .filter((r) => r.regency > 0)
        .sort((a, b) => a.regency - b.regency);
      if (table.length) patch.hafTable = table;
    }
    void bool;

    const [row] = await db
      .update(schoolSettings)
      .set(patch)
      .where(eq(schoolSettings.id, school.id))
      .returning();
    const hafT = (row.hafTable as unknown[])?.length ? row.hafTable : DEFAULT_HAF_TABLE;
    return NextResponse.json({
      ...row,
      weights: { ...DEFAULT_WEIGHTS, ...(row.weights ?? {}) },
      engine: { ...DEFAULT_ENGINE, ...(row.engine ?? {}) },
      hafTable: hafT,
    });
  } catch (error) {
    return fail(errorMessage(error), 500);
  }
}
