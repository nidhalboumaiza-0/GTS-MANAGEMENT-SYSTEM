import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const INLINE_ALLOWLIST = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
]);

const uuidSchema = z.string().uuid();

function uniformNotFound() {
  return new NextResponse("Not found", {
    status: 404,
    headers: {
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}

function sanitizeHeaderName(raw: string | null | undefined): string {
  const cleaned = (raw ?? "document")
    .split(/[\\/]/)
    .pop()
    ?.replace(/[\r\n"<>\\]/g, "")
    .trim();
  return cleaned && cleaned.length > 0 ? cleaned.slice(0, 120) : "document";
}

async function resolvePortalFileMeta(userId: string, fileId: string) {
  const admin = createAdminClient();
  const { data: meta, error } = await admin.rpc("portal_get_file_access", {
    p_user_id: userId,
    p_file_id: fileId,
  });
  if (error || !meta || typeof meta !== "object") return null;
  const row = meta as { storagePath?: string; mimeType?: string; originalName?: string | null };
  return row.storagePath ? { admin, row } : null;
}

async function streamSignedPortalFile(resolved: NonNullable<Awaited<ReturnType<typeof resolvePortalFileMeta>>>) {
  const { data: signed, error: signErr } = await resolved.admin.storage
    .from("student-files")
    .createSignedUrl(resolved.row.storagePath!, 60);
  if (signErr || !signed?.signedUrl) return uniformNotFound();

  const upstream = await fetch(signed.signedUrl);
  if (!upstream.ok || !upstream.body) return uniformNotFound();

  const mime = resolved.row.mimeType;
  const isSafeInline = Boolean(mime && INLINE_ALLOWLIST.has(mime));
  const filename = sanitizeHeaderName(resolved.row.originalName);

  return new NextResponse(upstream.body, {
    status: 200,
    headers: {
      "Content-Type": isSafeInline && mime ? mime : "application/octet-stream",
      "Content-Disposition": `${isSafeInline ? "inline" : "attachment"}; filename="${filename}"`,
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox; default-src 'none'",
    },
  });
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ fileId: string }> },
) {
  const { fileId } = await context.params;
  if (!uuidSchema.safeParse(fileId).success) return uniformNotFound();

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return uniformNotFound();

  const resolved = await resolvePortalFileMeta(user.id, fileId);
  return resolved ? streamSignedPortalFile(resolved) : uniformNotFound();
}
