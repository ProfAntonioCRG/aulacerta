import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db";
import { applicationAssets } from "@/db/schema";
import { BRAND } from "@/lib/brand";

export const dynamic = "force-dynamic";

export async function GET() {
  const [asset] = await db
    .select({ key: applicationAssets.key, updatedAt: applicationAssets.updatedAt })
    .from(applicationAssets)
    .where(eq(applicationAssets.key, "logo"))
    .limit(1);

  return NextResponse.json({
    ...BRAND,
    hasCustomLogo: Boolean(asset),
    updatedAt: asset?.updatedAt ?? null,
  });
}
