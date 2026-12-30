import { NextResponse } from "next/server";
import { streamEmailAttachmentResponse } from "@/features/emails/attachment-stream";
import { AuthError, requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string; part: string }> },
) {
  const { id, part } = await context.params;
  let session;
  try {
    session = await requireUser({ mode: "api" });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.code }, { status: err.status });
    }
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  return streamEmailAttachmentResponse({ emailId: id, part, supabase: session.supabase });
}
