import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { STUDENT_FILES_BUCKET } from "@/lib/supabase/storage";

export const dynamic = "force-dynamic";

/** A9: Serves a saved filled PDF (inline or attachment) after verifying staff access to its student. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) {
    return new NextResponse("Invalid id", { status: 400 });
  }
  const session = await requireUser({ locale: "fr", mode: "action" });
  const { data: row } = await session.supabase
    .from("student_saved_forms")
    .select("id, student_id, form_name, storage_path")
    .eq("id", id)
    .maybeSingle();
  if (!row) return new NextResponse("Not found", { status: 404 });
  if (!row.storage_path.startsWith(`${row.student_id}/forms/`)) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  const { data, error } = await session.supabase.storage.from(STUDENT_FILES_BUCKET).download(row.storage_path);
  if (error || !data) return new NextResponse("File unavailable", { status: 404 });

  const isDownload = new URL(request.url).searchParams.get("download") === "1";
  const safeName = row.form_name.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 80) || "form";
  return new NextResponse(Buffer.from(await data.arrayBuffer()), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${isDownload ? "attachment" : "inline"}; filename="${safeName}.pdf"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
}
