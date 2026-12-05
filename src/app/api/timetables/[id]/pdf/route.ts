import { NextResponse, type NextRequest } from "next/server";

import { errorMessage, fail } from "@/lib/api";
import { ensureSchool, loadTimetableBundle } from "@/lib/data";
import { buildPdf } from "@/lib/pdf";
import { buildPdfInput, buildView, type PdfReportType } from "@/lib/timetable-view";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Ctx = { params: Promise<{ id: string }> };

const TYPES: PdfReportType[] = ["professor_turma", "professor_disciplina", "turma_disciplina", "turma_completa", "geral"];

export async function GET(req: NextRequest, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const bundle = await loadTimetableBundle(Number(id));
    if (!bundle) return fail("Grade não encontrada", 404);
    const school = await ensureSchool();
    const view = buildView(bundle, (school.weekdays as number[]) ?? [2, 3, 4, 5, 6]);
    const origin = req.nextUrl.origin;
    const q = req.nextUrl.searchParams.get("type") as PdfReportType | null;
    const type: PdfReportType = q && TYPES.includes(q) ? q : "turma_disciplina";
    const pdf = await buildPdf(buildPdfInput(view, school, origin, type));
    const slug = view.timetable.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const filename = `grade-${slug}-${type}.pdf`;
    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return fail(errorMessage(error), 500);
  }
}
