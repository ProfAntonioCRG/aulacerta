import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";

import { db } from "@/db";
import { applicationAssets } from "@/db/schema";
import { fail } from "@/lib/api";
import { getBrandImage } from "@/lib/brand-server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_FILE_BYTES = 3 * 1024 * 1024;

function crossOrigin(req: NextRequest) {
  if (req.headers.get("sec-fetch-site") === "cross-site") return true;
  const origin = req.headers.get("origin");
  if (!origin) return false;
  try {
    const host = new URL(origin).host;
    return ![req.headers.get("host"), req.headers.get("x-forwarded-host"), req.nextUrl.host].includes(host);
  } catch {
    return true;
  }
}

export async function GET() {
  try {
    const logo = await getBrandImage();
    return new NextResponse(new Uint8Array(logo.buffer), {
      headers: {
        "Content-Type": logo.mimeType,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      },
    });
  } catch {
    return fail("Não foi possível carregar a marca.", 500);
  }
}

export async function PUT(req: NextRequest) {
  if (crossOrigin(req)) return fail("Origem não permitida.", 403);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_FILE_BYTES + 128 * 1024) {
    return fail("Envie uma imagem de até 3 MB.", 413);
  }

  try {
    const form = await req.formData();
    const file = form.get("logo");
    if (!(file instanceof File)) return fail("Selecione o arquivo do logotipo.");
    if (!file.size || file.size > MAX_FILE_BYTES) return fail("Envie uma imagem de até 3 MB.", 413);
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      return fail("Use uma imagem PNG, JPG ou WebP.");
    }

    const input = Buffer.from(await file.arrayBuffer());
    const image = sharp(input, { limitInputPixels: 12_000_000, failOn: "warning" });
    const metadata = await image.metadata();
    if (!["png", "jpeg", "webp"].includes(metadata.format ?? "")) {
      return fail("O conteúdo do arquivo não é uma imagem compatível.");
    }
    const normalized = await image
      .rotate()
      .resize({ width: 1600, height: 1200, fit: "inside", withoutEnlargement: true })
      .png({ compressionLevel: 9 })
      .toBuffer();

    await db.insert(applicationAssets).values({
      key: "logo",
      content: normalized.toString("base64"),
      mimeType: "image/png",
    }).onConflictDoUpdate({
      target: applicationAssets.key,
      set: { content: normalized.toString("base64"), mimeType: "image/png", updatedAt: new Date() },
    });
    return NextResponse.json({ ok: true, hasCustomLogo: true });
  } catch {
    return fail("Não foi possível salvar. Verifique se a imagem é válida e tente novamente.");
  }
}

export async function DELETE(req: NextRequest) {
  if (crossOrigin(req)) return fail("Origem não permitida.", 403);
  try {
    await db.delete(applicationAssets).where(eq(applicationAssets.key, "logo"));
    return NextResponse.json({ ok: true, hasCustomLogo: false });
  } catch {
    return fail("Não foi possível restaurar a versão vetorial.", 500);
  }
}
