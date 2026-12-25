import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { mapEmptyPdfFormWithAi } from "@/features/pdf-forms/form-mapper";
import { inspectUploadedPdf, type InspectedPdfResult } from "@/features/pdf-forms/pdf-inspect";
import { getVerifiedPresetByHash } from "@/features/pdf-forms/presets/cerfa-14571-06";
import type { MappingStatus } from "@/features/pdf-forms/types";
import { requireUser, type StaffSession } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/lib/supabase/database.types";

const PDF_TEMPLATES_BUCKET = "pdf-templates";

export const dynamic = "force-dynamic";

async function runInitialMapping(params: { session: StaffSession; bytes: Uint8Array; inspected: InspectedPdfResult }) {
  const { session, bytes, inspected } = params;
  const preset = getVerifiedPresetByHash(inspected.fileHash);
  if (preset) {
    // B2: Verified official preset recognised by SHA-256 — ready immediately with ZERO AI call.
    return { mapping: preset.mapping, aiModel: "verified-preset", aiMappedAt: null, mappingStatus: "ready" as MappingStatus, mappingError: null, presetRecognised: true };
  }
  if (inspected.looksPrefilled) {
    return {
      mapping: inspected.fields, aiModel: null, aiMappedAt: null,
      mappingStatus: "to_check" as MappingStatus,
      mappingError: `Prefilled PDF detected (${inspected.prefillReasons.join(", ")}). Not sent to AI.`,
      presetRecognised: false,
    };
  }
  try {
    const mapped = await mapEmptyPdfFormWithAi({
      formType: inspected.formType, inspectedFields: inspected.fields, candidates: inspected.candidates,
      scannedPages: inspected.scannedPages, pageTexts: inspected.pageTexts, pdfBytes: bytes,
      supabase: session.supabase, userId: session.user.id,
    });
    return { mapping: mapped.mapping, aiModel: mapped.modelId, aiMappedAt: new Date().toISOString(), mappingStatus: mapped.mappingStatus, mappingError: null, presetRecognised: false };
  } catch (err) {
    return { mapping: inspected.fields, aiModel: null, aiMappedAt: null, mappingStatus: "failed" as MappingStatus, mappingError: (err instanceof Error ? err.message : "AI mapping skipped").slice(0, 300), presetRecognised: false };
  }
}

const signedUploadConfirmSchema = z.object({
  storagePath: z.string().regex(/^pdf-templates\/[0-9a-f-]{36}\.pdf$/i),
  name: z.string().max(200).optional(),
  countryId: z.string().uuid().nullable().optional(),
});

async function storeAndMapTemplate(params: { session: StaffSession; bytes: Uint8Array; inspected: InspectedPdfResult; safeName: string; countryId: string | null; existingStoragePath?: string }) {
  const { session, bytes, inspected } = params;
  const storagePath = params.existingStoragePath ?? `pdf-templates/${crypto.randomUUID()}.pdf`;
  if (!params.existingStoragePath) {
    const { error: upErr } = await session.supabase.storage.from(PDF_TEMPLATES_BUCKET).upload(storagePath, bytes, { contentType: "application/pdf", upsert: false });
    if (upErr) return NextResponse.json({ errorKey: "uploadFailed" }, { status: 500 });
  }

  const mapped = await runInitialMapping({ session, bytes, inspected });
  const { data: created, error: insErr } = await session.supabase.from("pdf_form_templates").insert({
    name: params.safeName, country_id: params.countryId, storage_path: storagePath,
    file_hash: inspected.fileHash, form_type: inspected.formType, page_count: inspected.pageCount,
    file_size: bytes.byteLength,
    mapping: mapped.mapping as unknown as Database["public"]["Tables"]["pdf_form_templates"]["Insert"]["mapping"],
    mapping_status: mapped.mappingStatus, mapping_error: mapped.mappingError,
    ai_mapped_at: mapped.aiMappedAt, ai_model: mapped.aiModel, created_by: session.user.id,
  }).select("id, name, form_type, page_count, mapping, mapping_status, mapping_error, mapping_edited_by_human, file_hash").single();
  if (insErr || !created) return NextResponse.json({ errorKey: "saveFailed" }, { status: 500 });

  await session.supabase.rpc("log_activity", {
    p_action: "pdf_form_uploaded", p_entity: "pdf_form_templates", p_entity_id: created.id,
    p_details: { form_type: inspected.formType, page_count: inspected.pageCount, mapping_status: mapped.mappingStatus, preset: mapped.presetRecognised, prefilled: inspected.looksPrefilled },
  });
  return NextResponse.json({ template: created, reused: false, presetRecognised: mapped.presetRecognised, looksPrefilled: inspected.looksPrefilled, scannedPages: inspected.scannedPages });
}

async function handleExistingHash(session: StaffSession, inspected: InspectedPdfResult) {
  const { data: existing } = await session.supabase
    .from("pdf_form_templates")
    .select("id, name, form_type, page_count, mapping, mapping_status, mapping_error, mapping_edited_by_human, file_hash, is_active, created_by")
    .eq("file_hash", inspected.fileHash).maybeSingle();
  if (!existing) return null;
  if (!existing.is_active) {
    await session.supabase.from("pdf_form_templates").update({ is_active: true }).eq("id", existing.id).select("id").maybeSingle();
  }
  const canReplacePreset = session.profile.role === "admin" || existing.created_by === session.user.id;
  const preset = getVerifiedPresetByHash(inspected.fileHash);
  if (preset && !existing.mapping_edited_by_human) {
    // A5: Only report presetReplaced=true when DB row was actually updated (RLS permits owner/admin only).
    const { data: updated } = await session.supabase.from("pdf_form_templates").update({
      mapping: preset.mapping as unknown as Database["public"]["Tables"]["pdf_form_templates"]["Update"]["mapping"],
      mapping_status: "ready", mapping_error: null, ai_model: "verified-preset",
    }).eq("id", existing.id).select("id, name, form_type, page_count, mapping, mapping_status, mapping_error, mapping_edited_by_human, file_hash").maybeSingle();
    const effective = updated ?? { ...existing, mapping: preset.mapping, mapping_status: "ready" as MappingStatus, mapping_error: null };
    return NextResponse.json({
      template: effective, reused: true, presetRecognised: true, presetReplaced: Boolean(updated),
      dbUpdateBlocked: !updated, canReplacePreset, looksPrefilled: false, scannedPages: inspected.scannedPages,
    });
  }
  const hasMapping = Array.isArray(existing.mapping) && existing.mapping.length > 0;
  return NextResponse.json({
    template: existing, reused: hasMapping && existing.mapping_status !== "failed",
    presetRecognised: Boolean(preset && !existing.mapping_edited_by_human),
    presetAvailable: Boolean(preset && existing.mapping_edited_by_human),
    canReplacePreset,
    looksPrefilled: inspected.looksPrefilled, scannedPages: inspected.scannedPages,
  });
}

function resolveTemplateName(raw: FormDataEntryValue | null, fileName: string): string {
  return (String(raw ?? "").trim() || fileName.replace(/\.pdf$/i, "") || "Formulaire PDF").slice(0, 200);
}

async function removeUnreferencedTemplateObject(storagePath: string): Promise<void> {
  const admin = createAdminClient();
  const { count, error } = await admin
    .from("pdf_form_templates")
    .select("id", { count: "exact", head: true })
    .eq("storage_path", storagePath);
  if (error || (count ?? 0) > 0) return;
  await admin.storage.from(PDF_TEMPLATES_BUCKET).remove([storagePath]);
}

async function handleSignedUploadConfirm(session: StaffSession, request: Request) {
  const parsed = signedUploadConfirmSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ errorKey: "notPdf" }, { status: 400 });
  const { storagePath, name, countryId } = parsed.data;

  // Idempotent double-submit/retry guard: if a row already owns this storagePath, return it untouched.
  const { data: owned } = await session.supabase
    .from("pdf_form_templates")
    .select("id, name, form_type, page_count, mapping, mapping_status, mapping_error, mapping_edited_by_human, file_hash, is_active, created_by")
    .eq("storage_path", storagePath)
    .maybeSingle();
  if (owned) {
    return NextResponse.json({
      template: owned, reused: true, presetRecognised: false,
      canReplacePreset: session.profile.role === "admin" || owned.created_by === session.user.id,
      looksPrefilled: false, scannedPages: [],
    });
  }

  const { data: blob, error: dlErr } = await session.supabase.storage.from(PDF_TEMPLATES_BUCKET).download(storagePath);
  if (dlErr || !blob) return NextResponse.json({ errorKey: "uploadFailed" }, { status: 400 });

  const bytes = new Uint8Array(await blob.arrayBuffer());
  const inspected = await inspectUploadedPdf(bytes);
  if (!inspected.ok) {
    await removeUnreferencedTemplateObject(storagePath);
    return NextResponse.json({ errorKey: inspected.errorKey, message: inspected.message }, { status: 400 });
  }
  const existingRes = await handleExistingHash(session, inspected);
  if (existingRes) {
    await removeUnreferencedTemplateObject(storagePath);
    return existingRes;
  }
  return storeAndMapTemplate({
    session, bytes, inspected,
    safeName: resolveTemplateName(name ?? null, "Formulaire PDF.pdf"),
    countryId: countryId ?? null,
    existingStoragePath: storagePath,
  });
}

export async function POST(request: Request) {
  try {
    const session = await requireUser({ locale: "fr", mode: "action" });
    const ct = request.headers.get("content-type") ?? "";
    if (ct.includes("application/json")) return await handleSignedUploadConfirm(session, request);

    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) return NextResponse.json({ errorKey: "notPdf" }, { status: 400 });

    const bytes = new Uint8Array(await file.arrayBuffer());
    const inspected = await inspectUploadedPdf(bytes);
    if (!inspected.ok) return NextResponse.json({ errorKey: inspected.errorKey, message: inspected.message }, { status: 400 });

    const existingRes = await handleExistingHash(session, inspected);
    if (existingRes) return existingRes;

    const safeName = resolveTemplateName(formData.get("name"), file.name);
    const countryId = String(formData.get("countryId") ?? "").trim() || null;
    return await storeAndMapTemplate({ session, bytes, inspected, safeName, countryId });
  } catch {
    return NextResponse.json({ errorKey: "uploadFailed" }, { status: 500 });
  }
}
