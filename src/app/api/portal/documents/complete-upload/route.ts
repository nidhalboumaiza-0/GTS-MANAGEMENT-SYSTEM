import { NextResponse } from "next/server";
import { z } from "zod";
import { sniffAllowedDocumentMime } from "@/lib/files/magic-bytes";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const MAX_BYTES = 10_485_760;
const STORAGE_PATH_RE = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(pdf|jpg|png)$/;

const requestSchema = z.object({
  studentDocumentId: z.string().uuid(),
  storagePath: z.string().regex(STORAGE_PATH_RE),
  originalName: z.string().trim().min(1).max(180),
  mimeType: z.enum(["application/pdf", "image/jpeg", "image/png"]),
  size: z.number().int().min(1).max(MAX_BYTES),
});

function noStoreJson(body: unknown, status: number) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}

function sanitizeFileName(raw: string): string {
  const leaf = raw.split(/[\\/]/).pop() ?? "document";
  const cleaned = leaf.replace(/[\r\n"<>\\]/g, "").trim();
  return cleaned.length > 0 ? cleaned.slice(0, 180) : "document";
}

async function verifyUploadedObject(
  admin: ReturnType<typeof createAdminClient>,
  storagePath: string,
  expectedMime: "application/pdf" | "image/jpeg" | "image/png",
): Promise<{ ok: true; size: number } | { ok: false }> {
  const { data: blob, error } = await admin.storage.from("student-files").download(storagePath);
  if (error || !blob) return { ok: false };
  if (blob.size <= 0 || blob.size > MAX_BYTES) {
    await admin.storage.from("student-files").remove([storagePath]);
    return { ok: false };
  }
  const head = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
  const detectedMime = sniffAllowedDocumentMime(head);
  if (!detectedMime || detectedMime !== expectedMime) {
    await admin.storage.from("student-files").remove([storagePath]);
    return { ok: false };
  }
  return { ok: true, size: blob.size };
}

async function prepareAndValidateOwnership(
  admin: ReturnType<typeof createAdminClient>,
  userId: string,
  input: z.infer<typeof requestSchema>,
): Promise<boolean> {
  const { data: prepared, error } = await admin.rpc("portal_prepare_document_upload" as never, {
    p_user_id: userId,
    p_student_document_id: input.studentDocumentId,
    p_mime_type: input.mimeType,
    p_size: input.size,
  } as never);
  const resolved = prepared as { studentId?: string; documentId?: string } | null;
  if (error || !resolved?.studentId || !resolved.documentId) return false;
  return input.storagePath.startsWith(`${resolved.studentId}/${resolved.documentId}/`);
}

export async function POST(request: Request) {
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return noStoreJson({ errorKey: "invalidFile" }, 400);

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return noStoreJson({ errorKey: "unauthorized" }, 404);

  const admin = createAdminClient();
  const allowed = await prepareAndValidateOwnership(admin, user.id, parsed.data);
  if (!allowed) return noStoreJson({ errorKey: "notAllowed" }, 404);

  const verified = await verifyUploadedObject(admin, parsed.data.storagePath, parsed.data.mimeType);
  if (!verified.ok) return noStoreJson({ errorKey: "invalidFile" }, 400);

  const { data: result, error: doneErr } = await admin.rpc("portal_complete_document_upload" as never, {
    p_user_id: user.id,
    p_student_document_id: parsed.data.studentDocumentId,
    p_storage_path: parsed.data.storagePath,
    p_original_name: sanitizeFileName(parsed.data.originalName),
    p_mime_type: parsed.data.mimeType,
    p_size: verified.size,
  } as never);
  const payload = result as { ok?: boolean; fileId?: string; notifiedCount?: number } | null;
  if (doneErr || !payload?.ok) {
    await admin.storage.from("student-files").remove([parsed.data.storagePath]);
    return noStoreJson({ errorKey: "uploadFailed" }, 500);
  }
  return noStoreJson({ ok: true, fileId: payload.fileId, notifiedCount: payload.notifiedCount ?? 0 }, 200);
}
