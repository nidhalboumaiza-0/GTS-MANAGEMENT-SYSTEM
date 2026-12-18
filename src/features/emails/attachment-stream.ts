import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import type { Database } from "@/lib/supabase/database.types";
import { ImapFlowInboxClient, type EmailInboxClient } from "./imap-client";

function toWebReadableStream(asyncIter: AsyncIterable<Uint8Array>): ReadableStream<Uint8Array> {
  const iterator = asyncIter[Symbol.asyncIterator]();
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const { value, done } = await iterator.next();
      if (done) controller.close();
      else controller.enqueue(value);
    },
    async cancel() {
      await iterator.return?.();
    },
  });
}

function sanitizeFilename(name: string): string {
  return name.replace(/["\\\r\n]/g, "_").slice(0, 140) || "attachment";
}

export async function streamEmailAttachmentResponse(opts: {
  emailId: string;
  part: string;
  supabase: SupabaseClient<Database>;
  inboxClient?: EmailInboxClient;
}): Promise<NextResponse> {
  const { data: email } = await opts.supabase
    .from("emails")
    .select("id, imap_uid, student_id, attachments")
    .eq("id", opts.emailId)
    .maybeSingle();

  if (!email) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const attachments = Array.isArray(email.attachments) ? (email.attachments as Array<Record<string, unknown>>) : [];
  const meta = attachments.find((a) => a && a.part === opts.part);
  if (!meta || !email.imap_uid) return NextResponse.json({ error: "Attachment not found" }, { status: 404 });

  const inbox = opts.inboxClient ?? new ImapFlowInboxClient();
  if (!inbox.isConfigured()) return NextResponse.json({ error: "Inbox not configured" }, { status: 503 });

  const downloaded = await inbox.withReadOnlyMailbox((mailbox) => mailbox.downloadPart(email.imap_uid!, opts.part));
  if (!downloaded) return NextResponse.json({ error: "Attachment unavailable on server" }, { status: 404 });

  const filename = sanitizeFilename(String(meta.name ?? downloaded.filename));
  await opts.supabase.rpc("log_activity", {
    p_action: "email_attachment_viewed",
    p_entity: "emails",
    p_entity_id: email.id,
    p_student_id: email.student_id ?? undefined,
    p_details: { part: opts.part, name: filename },
  });

  const headers = new Headers({
    "Content-Type": String(meta.contentType ?? downloaded.contentType ?? "application/octet-stream"),
    "Content-Disposition": `inline; filename="${filename}"`,
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "no-store",
  });

  return new NextResponse(toWebReadableStream(downloaded.content), { status: 200, headers });
}
