import { zipSync, strToU8 } from "fflate";
import { NextResponse } from "next/server";

import { collectProjectFiles } from "../../../../../scripts/project-files.mjs";
import { getBrandImage } from "@/lib/brand-server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  if (process.env.AULACERTA_ENABLE_SOURCE_DOWNLOAD !== "true") {
    return NextResponse.json({ error: "A exportação do código está desativada neste ambiente." }, { status: 403 });
  }
  try {
    const files = await collectProjectFiles(process.cwd());
    const logo = await getBrandImage();
    if (logo.custom) {
      files["aulacerta/public/brand/aulacerta-logo.png"] = new Uint8Array(logo.buffer);
      // Inclui apenas a imagem da marca, nunca os outros registros do banco.
      files["aulacerta/public/brand/aulacerta-logo.svg"] = strToU8(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 650"><image width="1200" height="650" preserveAspectRatio="xMidYMid meet" href="data:image/png;base64,${logo.buffer.toString("base64")}"/></svg>`,
      );
    }
    const zipped = zipSync(files, { level: 6 });
    return new NextResponse(new Uint8Array(zipped), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="aulacerta.zip"',
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("AulaCerta: falha ao gerar pacote de código", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Não foi possível exportar o projeto neste servidor. Consulte o README para gerar o pacote localmente." }, { status: 500 });
  }
}
