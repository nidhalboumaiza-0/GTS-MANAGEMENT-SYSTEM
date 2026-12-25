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

function bytesToStream(bytes: Uint8Array): ReadableStream<Uint8Array> {
  const CHUNK_SIZE = 64 * 1024;
  let offset = 0;
  return new ReadableStream({
    pull(controller) {
      if (offset >= bytes.byteLength) { controller.close(); return; }
      const end = Math.min(offset + CHUNK_SIZE, bytes.byteLength);
      controller.enqueue(bytes.subarray(offset, end));
      offset = end;
    },
  });
}

function buildFillResponse(res: Awaited<ReturnType<typeof fillStudentPdfForm>>, mode: "preview" | "download" | "save") {
  const safeName = res.templateName.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 80) || "form";
  if (mode === "download") {
    return new Response(bytesToStream(res.pdfBytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${safeName}.pdf"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
      },
    });
  }
  const summary = {
    templateId: res.templateId, templateName: res.templateName, filledCount: res.filledCount,
    totalQuestions: res.totalQuestions, answeredCount: res.answeredCount, missingFields: res.missingFields,
    studentToComplete: res.studentToComplete, warnings: res.warnings, savedFormId: res.savedFormId ?? null,
  };
  const fd = new FormData();
  fd.append("summary", new Blob([JSON.stringify(summary)], { type: "application/json" }), "summary.json");
  fd.append("pdf", new Blob([Buffer.from(res.pdfBytes)], { type: "application/pdf" }), `${safeName}.pdf`);
  return new Response(fd, { headers: { "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store" } });
}

/**
 * Streams filled PDFs without large summary headers or base64 JSON inflation.
 * - download: raw PDF ReadableStream
 * - preview/save: multipart/form-data body ("summary" JSON part + "pdf" binary part)
 */
export async function POST(request: Request) {
  try {
    const body = fillRequestSchema.safeParse(await request.json());
    if (!body.success) return NextResponse.json({ errorKey: "invalidInput" }, { status: 400 });
    const d = body.data;
    const session = await requireUser({ locale: "fr", mode: "action" });
    const res = await fillStudentPdfForm({
      supabase: session.supabase, actorUserId: session.user.id, studentId: d.studentId,
      templateId: d.templateId, applicationId: d.applicationId, overrides: d.overrides,
      mappingOverride: d.mappingOverride as PdfFormFieldBox[] | undefined, saveToStudentFile: d.mode === "save",
    });
    return buildFillResponse(res, d.mode);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Fill failed";
    return NextResponse.json({ errorKey: "fillFailed", message: msg }, { status: msg.includes("Forbidden") ? 403 : 500 });
  }
}
