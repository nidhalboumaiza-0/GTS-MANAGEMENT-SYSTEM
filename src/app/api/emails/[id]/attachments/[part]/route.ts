import { NextResponse } from "next/server";
import { streamEmailAttachmentResponse } from "@/features/emails/attachment-stream";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string; part: string }> },
) {
  const { id, part } = await context.params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  return streamEmailAttachmentResponse({ emailId: id, part, supabase });
}
