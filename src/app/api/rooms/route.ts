import { NextResponse, type NextRequest } from "next/server";

import { asc, eq } from "drizzle-orm";

import { db } from "@/db";
import { rooms } from "@/db/schema";
import { errorMessage, fail, num, readJson, reqStr, str } from "@/lib/api";

export const dynamic = "force-dynamic";

type RoomType =
  | "sala_aula"
  | "laboratorio"
  | "sala_ambiente"
  | "quadra"
  | "auditorio"
  | "biblioteca"
  | "outro";

const ROOM_TYPES: RoomType[] = [
  "sala_aula",
  "laboratorio",
  "sala_ambiente",
  "quadra",
  "auditorio",
  "biblioteca",
  "outro",
];

export async function GET() {
  try {
    return NextResponse.json(await db.select().from(rooms).orderBy(asc(rooms.name)));
  } catch (error) {
    return fail(errorMessage(error), 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const data = await readJson<Record<string, unknown>>(req);
    const name = reqStr(data.name, "nome da sala");
    const roomType = (str(data.roomType) ?? "sala_aula") as RoomType;
    const [row] = await db
      .insert(rooms)
      .values({
        name,
        siteId: data.siteId ? num(data.siteId, 0) || null : null,
        capacity: Math.max(1, num(data.capacity, 30)),
        roomType: ROOM_TYPES.includes(roomType) ? roomType : "sala_aula",
      })
      .returning();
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
    if (data.siteId !== undefined) patch.siteId = data.siteId ? num(data.siteId, 0) || null : null;
    if (data.capacity !== undefined) patch.capacity = Math.max(1, num(data.capacity, 30));
    const rt = str(data.roomType) as RoomType | null;
    if (rt && ROOM_TYPES.includes(rt)) patch.roomType = rt;
    const [row] = await db.update(rooms).set(patch).where(eq(rooms.id, id)).returning();
    if (!row) return fail("Sala não encontrada", 404);
    return NextResponse.json(row);
  } catch (error) {
    return fail(errorMessage(error), 500);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const id = num(new URL(req.url).searchParams.get("id"), 0);
    if (!id) return fail("id inválido");
    await db.delete(rooms).where(eq(rooms.id, id));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return fail(errorMessage(error), 500);
  }
}
