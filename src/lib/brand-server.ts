import { readFile } from "node:fs/promises";
import path from "node:path";

import { eq } from "drizzle-orm";
import sharp from "sharp";

import { db } from "@/db";
import { applicationAssets } from "@/db/schema";

export async function getBrandImage() {
  const [asset] = await db
    .select()
    .from(applicationAssets)
    .where(eq(applicationAssets.key, "logo"))
    .limit(1);

  if (asset) {
    return {
      buffer: Buffer.from(asset.content, "base64"),
      mimeType: asset.mimeType,
      custom: true,
    };
  }

  return {
    buffer: await readFile(path.join(process.cwd(), "public/brand/aulacerta-logo.svg")),
    mimeType: "image/svg+xml",
    custom: false,
  };
}

/** PDFKit aceita PNG/JPEG; o SVG de referência é convertido no servidor. */
export async function getBrandPdfImage() {
  const logo = await getBrandImage();
  return sharp(logo.buffer)
    .resize({ width: 1200, height: 650, fit: "inside", withoutEnlargement: true })
    .png()
    .toBuffer();
}
