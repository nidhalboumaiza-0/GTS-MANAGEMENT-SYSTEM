import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";

const PDF_TEMPLATES_BUCKET = "pdf-templates";

export const dynamic = "force-dynamic";

/**
 * B2: Issues a short-lived signed upload URL so blank PDF templates (up to 10 MB)
 * upload directly to Supabase Storage, bypassing Vercel's 4.5 MB request body limit.
 */
export async function POST() {
  try {
    const session = await requireUser({ locale: "fr", mode: "action" });
    const storagePath = `pdf-templates/${crypto.randomUUID()}.pdf`;
    const { data, error } = await session.supabase.storage
      .from(PDF_TEMPLATES_BUCKET)
      .createSignedUploadUrl(storagePath);
    if (error || !data) {
      return NextResponse.json({ errorKey: "uploadFailed" }, { status: 500 });
    }
    return NextResponse.json(
      { storagePath, token: data.token, signedUrl: data.signedUrl },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json({ errorKey: "uploadFailed" }, { status: 500 });
  }
}
