import { NextResponse } from "next/server";
import { z } from "zod";
import { fillStudentPdfForm } from "@/features/pdf-forms/fill-service";
import { pdfFieldMappingBoxSchema } from "@/features/pdf-forms/schemas";
import type { PdfFormFieldBox } from "@/features/pdf-forms/types";
import { requireUser } from "@/lib/auth";

const fillRequestSchema = z.object({
  studentId: z.string().uuid(),
  templateId: z.string().uuid(),
  applicationId: z.string().uuid().nullable().optional(),
  overrides: z.record(z.string(), z.string().max(500)).optional(),
  mappingOverride: z.array(pdfFieldMappingBoxSchema).max(250).optional(),
  mode: z.enum(["preview", "download", "save"]).default("preview"),
});

export const dynamic = "force-dynamic";

function encodeSummaryHeader(payload: Record<string, unknown>): string {
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

/**
 * B2: Returns filled PDFs as raw binary streams (no +33% base64 JSON inflation),
 * carrying summary metadata in the X-Pdf-Fill-Summary base64url header.
 */
export async function POST(request: Request) {
  try {
    const body = fillRequestSchema.safeParse(await request.json());
    if (!body.success) return NextResponse.json({ errorKey: "invalidInput" }, { status: 400 });
    const d = body.data;
    const session = await requireUser({ locale: "fr", mode: "action" });

    const res = await fillStudentPdfForm({
      supabase: session.supabase,
      actorUserId: session.user.id,
      studentId: d.studentId,
      templateId: d.templateId,
      applicationId: d.applicationId,
      overrides: d.overrides,
      mappingOverride: d.mappingOverride as PdfFormFieldBox[] | undefined,
      saveToStudentFile: d.mode === "save",
    });

    const safeName = res.templateName.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 80) || "form";
    const summaryHeader = encodeSummaryHeader({
      templateId: res.templateId,
      templateName: res.templateName,
      filledCount: res.filledCount,
      totalQuestions: res.totalQuestions,
      answeredCount: res.answeredCount,
      missingFields: res.missingFields,
      studentToComplete: res.studentToComplete,
      warnings: res.warnings,
      savedFormId: res.savedFormId ?? null,
    });

    return new NextResponse(Buffer.from(res.pdfBytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${d.mode === "download" ? "attachment" : "inline"}; filename="${safeName}.pdf"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
        "X-Pdf-Fill-Summary": summaryHeader,
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Fill failed";
    const status = msg.includes("Forbidden") ? 403 : 500;
    return NextResponse.json({ errorKey: "fillFailed", message: msg }, { status });
  }
}
