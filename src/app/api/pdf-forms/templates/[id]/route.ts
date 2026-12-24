import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireUser({ locale: "fr", mode: "action" });
  const { data: tpl } = await session.supabase
    .from("pdf_form_templates")
    .select("storage_path")
    .eq("id", id)
    .maybeSingle();
  if (!tpl) return new NextResponse("Not found", { status: 404 });

  const { data, error } = await session.supabase.storage.from("pdf-templates").download(tpl.storage_path);
  if (error || !data) return new NextResponse("Download failed", { status: 500 });

  return new NextResponse(Buffer.from(await data.arrayBuffer()), {
    headers: {
      "Content-Type": "application/pdf",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
}
