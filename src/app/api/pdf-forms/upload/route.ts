import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { mapEmptyPdfFormWithAi } from "@/features/pdf-forms/form-mapper";
import { inspectUploadedPdf, type InspectedPdfResult } from "@/features/pdf-forms/pdf-inspect";
import { requireUser, type StaffSession } from "@/lib/auth";
import type { Database } from "@/lib/supabase/database.types";

const PDF_TEMPLATES_BUCKET = "pdf-templates";

export const dynamic = "force-dynamic";

async function storeAndMapTemplate(params: {
  session: StaffSession;
  bytes: Uint8Array;
  inspected: InspectedPdfResult;
  safeName: string;
  countryId: string | null;
}) {
  const { session, bytes, inspected } = params;
  const storagePath = `pdf-templates/${crypto.randomUUID()}.pdf`;
  const { error: upErr } = await session.supabase.storage
    .from(PDF_TEMPLATES_BUCKET)
    .upload(storagePath, bytes, { contentType: "application/pdf", upsert: false });
  if (upErr) return { error: NextResponse.json({ errorKey: "uploadFailed" }, { status: 500 }) };

  let mapping = inspected.fields;
  let aiModel: string | null = null;
  let aiMappedAt: string | null = null;
  let aiWarning: string | null = null;
  try {
    const mapped = await mapEmptyPdfFormWithAi({
      formType: inspected.formType, inspectedFields: inspected.fields, pageTexts: inspected.pageTexts,
      supabase: session.supabase, userId: session.user.id,
    });
    mapping = mapped.mapping;
    aiModel = mapped.modelId;
    aiMappedAt = new Date().toISOString();
  } catch (err) {
    aiWarning = err instanceof Error ? err.message : "AI mapping skipped";
  }

  const { data: created, error: insErr } = await session.supabase
    .from("pdf_form_templates")
    .insert({
      name: params.safeName, country_id: params.countryId, storage_path: storagePath,
      file_hash: inspected.fileHash, form_type: inspected.formType, page_count: inspected.pageCount,
      file_size: bytes.byteLength,
      mapping: mapping as unknown as Database["public"]["Tables"]["pdf_form_templates"]["Insert"]["mapping"],
      ai_mapped_at: aiMappedAt, ai_model: aiModel, created_by: session.user.id,
    })
    .select("id, name, form_type, page_count, mapping, file_hash")
    .single();
  if (insErr || !created) return { error: NextResponse.json({ errorKey: "saveFailed" }, { status: 500 }) };

  await session.supabase.rpc("log_activity", {
    p_action: "pdf_form_uploaded", p_entity: "pdf_form_templates", p_entity_id: created.id,
    p_details: { form_type: inspected.formType, page_count: inspected.pageCount, ai_mapped: Boolean(aiMappedAt) },
  });
  return { response: NextResponse.json({ template: created, reused: false, aiWarning }) };
}

export async function POST(request: Request) {
  try {
    const session = await requireUser({ locale: "fr", mode: "action" });
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) return NextResponse.json({ errorKey: "notPdf" }, { status: 400 });

    const bytes = new Uint8Array(await file.arrayBuffer());
    const inspected = await inspectUploadedPdf(bytes);
    if (!inspected.ok) return NextResponse.json({ errorKey: inspected.errorKey, message: inspected.message }, { status: 400 });

    const { data: existing } = await session.supabase.from("pdf_form_templates").select("id, name, form_type, page_count, mapping, file_hash").eq("file_hash", inspected.fileHash).maybeSingle();
    if (existing) return NextResponse.json({ template: existing, reused: true });

    const nameRaw = String(formData.get("name") ?? "").trim();
    const countryId = String(formData.get("countryId") ?? "").trim() || null;
    const safeName = (nameRaw || file.name.replace(/\.pdf$/i, "") || "Formulaire PDF").slice(0, 200);
    const out = await storeAndMapTemplate({ session, bytes, inspected, safeName, countryId });
    return out.error ?? out.response;
  } catch {
    return NextResponse.json({ errorKey: "uploadFailed" }, { status: 500 });
  }
}
