import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const ALLOWED_MIME_EXT: Record<string, "pdf" | "jpg" | "png"> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
};

const requestSchema = z.object({
  studentDocumentId: z.string().uuid(),
  mimeType: z.enum(["application/pdf", "image/jpeg", "image/png"]),
  size: z.number().int().min(1).max(10_485_760),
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

export async function POST(request: Request) {
  const rawBody = await request.json().catch(() => null);
  const parsed = requestSchema.safeParse(rawBody);
  if (!parsed.success) return noStoreJson({ errorKey: "invalidFile" }, 400);

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return noStoreJson({ errorKey: "unauthorized" }, 404);

  const admin = createAdminClient();
  const { data: meta, error: rpcErr } = await admin.rpc("portal_prepare_document_upload" as never, {
    p_user_id: user.id,
    p_student_document_id: parsed.data.studentDocumentId,
    p_mime_type: parsed.data.mimeType,
    p_size: parsed.data.size,
  } as never);
  const resolved = meta as { studentId?: string; documentId?: string } | null;
  if (rpcErr || !resolved?.studentId || !resolved?.documentId) {
    return noStoreJson({ errorKey: "notAllowed" }, 404);
  }

  const ext = ALLOWED_MIME_EXT[parsed.data.mimeType];
  const storagePath = `${resolved.studentId}/${resolved.documentId}/${crypto.randomUUID()}.${ext}`;
  const { data: signed, error: signErr } = await admin.storage
    .from("student-files")
    .createSignedUploadUrl(storagePath);
  if (signErr || !signed?.signedUrl) {
    return noStoreJson({ errorKey: "uploadFailed" }, 500);
  }

  return noStoreJson({ signedUrl: signed.signedUrl, storagePath }, 200);
}
