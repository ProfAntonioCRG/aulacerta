import { NextResponse, type NextRequest } from "next/server";

import { eq } from "drizzle-orm";

import { db } from "@/db";
import { sendLogs } from "@/db/schema";
import { errorMessage, fail, readJson } from "@/lib/api";
import { ensureSchool, loadTimetableBundle } from "@/lib/data";
import { buildPdf } from "@/lib/pdf";
import { buildPdfInput, buildView } from "@/lib/timetable-view";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Ctx = { params: Promise<{ id: string }> };

type SendResult = {
  channel: "email" | "whatsapp";
  recipient: string;
  status: "enviado" | "link" | "falhou";
  url?: string;
  detail?: string;
};

function normalizePhone(raw: string | null): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 10) return null;
  return digits.startsWith("55") ? digits : `55${digits}`;
}

export async function GET(req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params;
  const bundle = await loadTimetableBundle(Number(id));
  if (!bundle) return fail("Grade não encontrada", 404);
  const origin = req.nextUrl.origin;
  return NextResponse.json({
    pdfUrl: `${origin}/api/timetables/${id}/pdf`,
    viewUrl: `${origin}/grade/${id}`,
    sendLogs: bundle.sendLogs,
  });
}

export async function POST(req: NextRequest, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const timetableId = Number(id);
    const bundle = await loadTimetableBundle(timetableId);
    if (!bundle) return fail("Grade não encontrada", 404);

    const school = await ensureSchool();
    const data = await readJson<{
      channel?: string;
      message?: string;
      targets?: string;
      custom?: string[];
    }>(req);
    const channel = data.channel === "whatsapp" ? "whatsapp" : "email";
    const origin = req.nextUrl.origin;
    const pdfUrl = `${origin}/api/timetables/${timetableId}/pdf`;
    const viewUrl = `${origin}/grade/${timetableId}`;

    let recipients: string[] = [];
    if (data.targets === "custom" && Array.isArray(data.custom)) {
      recipients = data.custom.map((r) => String(r).trim()).filter(Boolean);
    } else {
      recipients =
        channel === "email"
          ? bundle.teachers.map((t) => t.email).filter((e): e is string => !!e)
          : bundle.teachers.map((t) => t.whatsapp).filter((w): w is string => !!w);
    }
    recipients = Array.from(new Set(recipients));

    const message =
      data.message?.trim() ||
      `Olá! A grade de horários "${bundle.timetable.name}" de ${school.name} foi publicada. ` +
        `Visualize em: ${viewUrl} · PDF: ${pdfUrl}`;

    let pdfBuffer: Buffer | null = null;
    if (channel === "email" && process.env.RESEND_API_KEY) {
      const view = buildView(bundle, (school.weekdays as number[]) ?? [2, 3, 4, 5, 6]);
      pdfBuffer = await buildPdf(buildPdfInput(view, school, origin));
    }

    const results: SendResult[] = [];
    for (const recipient of recipients) {
      let status: SendResult["status"] = "link";
      let url: string | undefined;
      let detail: string | undefined;

      if (channel === "whatsapp") {
        const phone = normalizePhone(recipient);
        url = `https://wa.me/${phone ?? recipient.replace(/\D/g, "")}?text=${encodeURIComponent(message)}`;
        detail = phone ? undefined : "número incompleto";
      } else if (process.env.RESEND_API_KEY) {
        try {
          const response = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              from: process.env.RESEND_FROM ?? "Grade de Horários <onboarding@resend.dev>",
              to: [recipient],
              subject: `${school.name} — Grade de horários aprovada`,
              text: message,
              attachments: pdfBuffer
                ? [{ filename: "grade-de-horarios.pdf", content: pdfBuffer.toString("base64") }]
                : undefined,
            }),
          });
          if (response.ok) {
            status = "enviado";
          } else {
            status = "falhou";
            detail = (await response.text()).slice(0, 300);
          }
        } catch (error) {
          status = "falhou";
          detail = errorMessage(error);
        }
      } else {
        url = `mailto:${recipient}?subject=${encodeURIComponent(
          `${school.name} — Grade de horários aprovada`,
        )}&body=${encodeURIComponent(message)}`;
        detail = "RESEND_API_KEY não configurada — aberto via cliente de e-mail";
      }

      results.push({ channel, recipient, status, url, detail });
      await db.insert(sendLogs).values({
        timetableId,
        channel,
        recipient,
        message: message.slice(0, 2000),
        status,
        provider: channel === "whatsapp" ? "wa.me" : process.env.RESEND_API_KEY ? "resend" : "mailto",
        detail: detail ?? url ?? null,
      });
    }

    const logs = await db.select().from(sendLogs).where(eq(sendLogs.timetableId, timetableId));
    return NextResponse.json({ ok: true, results, sendLogs: logs });
  } catch (error) {
    return fail(errorMessage(error), 500);
  }
}
