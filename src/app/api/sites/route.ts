import { NextResponse, type NextRequest } from "next/server";

import { asc, eq } from "drizzle-orm";

import { db } from "@/db";
import { siteDistances, sites } from "@/db/schema";
import { errorMessage, fail, num, readJson, reqStr, str } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [siteRows, distanceRows] = await Promise.all([
      db.select().from(sites).orderBy(asc(sites.name)),
      db.select().from(siteDistances),
    ]);
    return NextResponse.json({ sites: siteRows, distances: distanceRows });
  } catch (error) {
    return fail(errorMessage(error), 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const data = await readJson<Record<string, unknown>>(req);
    const name = reqStr(data.name, "nome da sede");
    const [row] = await db
      .insert(sites)
      .values({ name, address: str(data.address) })
      .returning();

    const distances = Array.isArray(data.distances) ? (data.distances as Record<string, unknown>[]) : [];
    for (const d of distances) {
      const toSiteId = num(d.toSiteId, 0);
      const minutes = num(d.minutes, 0);
      if (!toSiteId || toSiteId === row.id) continue;
      await upsertDistance(row.id, toSiteId, minutes);
      await upsertDistance(toSiteId, row.id, minutes);
    }

    return NextResponse.json(row, { status: 201 });
  } catch (error) {
    return fail(errorMessage(error), 500);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const id = num(new URL(req.url).searchParams.get("id"), 0);
    if (!id) return fail("id inválido");
    const data = await readJson<Record<string, unknown>>(req);
    const patch: Record<string, unknown> = {};
    const name = str(data.name);
    if (name) patch.name = name;
    if (data.address !== undefined) patch.address = str(data.address);
    const [row] = await db.update(sites).set(patch).where(eq(sites.id, id)).returning();
    if (!row) return fail("Sede não encontrada", 404);

    if (Array.isArray(data.distances)) {
      const list = data.distances as Record<string, unknown>[];
      for (const d of list) {
        const toSiteId = num(d.toSiteId, 0);
        const minutes = num(d.minutes, 0);
        if (!toSiteId || toSiteId === id) continue;
        await upsertDistance(id, toSiteId, minutes);
        await upsertDistance(toSiteId, id, minutes);
      }
    }

    return NextResponse.json(row);
  } catch (error) {
    return fail(errorMessage(error), 500);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const id = num(new URL(req.url).searchParams.get("id"), 0);
    if (!id) return fail("id inválido");
    await db.delete(siteDistances).where(eq(siteDistances.fromSiteId, id));
    await db.delete(siteDistances).where(eq(siteDistances.toSiteId, id));
    await db.delete(sites).where(eq(sites.id, id));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return fail(errorMessage(error), 500);
  }
}

async function upsertDistance(fromSiteId: number, toSiteId: number, minutes: number) {
  const existing = await db
    .select()
    .from(siteDistances)
    .where(eq(siteDistances.fromSiteId, fromSiteId))
    .limit(1000);
  const match = existing.find((d) => d.toSiteId === toSiteId);
  if (match) {
    await db.update(siteDistances).set({ minutes }).where(eq(siteDistances.id, match.id));
  } else {
    await db.insert(siteDistances).values({ fromSiteId, toSiteId, minutes });
  }
}
