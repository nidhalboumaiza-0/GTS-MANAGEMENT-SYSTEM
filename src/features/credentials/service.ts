import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import type { Database } from "@/lib/supabase/database.types";
import {
  revealCredentialSchema,
  saveCredentialSchema,
  type CredentialActionErrorKey,
} from "./schemas";
import type {
  RevealedStudentCredential,
  StudentCredentialSummary,
} from "./types";

export interface CredentialActor {
  id: string;
  isActive: boolean;
}

const EMPTY_SUMMARY: StudentCredentialSummary = {
  hasCredentials: false,
  email: null,
  updatedAt: null,
  updatedByName: null,
};

export async function getStudentCredentialSummaryWithClient(
  supabase: SupabaseClient<Database>,
  actor: CredentialActor,
  studentId: string,
): Promise<StudentCredentialSummary> {
  if (!actor.isActive) {
    throw new Error("Forbidden");
  }

  const { data, error } = await supabase.rpc("get_student_credential_summary", {
    p_student_id: studentId,
  });

  if (error || !data || data.length === 0) {
    return EMPTY_SUMMARY;
  }

  const row = data[0];
  return {
    hasCredentials: Boolean(row.has_credentials),
    email: row.email ?? null,
    updatedAt: row.updated_at ?? null,
    updatedByName: row.updated_by_name ?? null,
  };
}

export async function revealStudentCredentialWithClient(
  supabase: SupabaseClient<Database>,
  actor: CredentialActor,
  input: unknown,
): Promise<{
  ok: boolean;
  data?: RevealedStudentCredential;
  errorKey?: CredentialActionErrorKey;
}> {
  const parsed = revealCredentialSchema.safeParse(input);
  if (!parsed.success) return { ok: false, errorKey: "invalidInput" };
  if (!actor.isActive) return { ok: false, errorKey: "forbidden" };

  const { data, error } = await supabase.rpc("read_student_credential_encrypted", {
    p_student_id: parsed.data.studentId,
  });

  if (error) {
    const msg = error.message.toLowerCase();
    if (msg.includes("forbidden")) return { ok: false, errorKey: "forbidden" };
    if (msg.includes("not found")) return { ok: false, errorKey: "notFound" };
    return { ok: false, errorKey: "actionFailed" };
  }

  const row = data?.[0];
  if (!row) return { ok: false, errorKey: "notFound" };

  try {
    const password = decryptSecret({
      ciphertext: row.encrypted_password,
      iv: row.iv,
      authTag: row.auth_tag,
    });
    return { ok: true, data: { email: row.email, password } };
  } catch {
    return { ok: false, errorKey: "decryptFailed" };
  }
}

export async function saveStudentCredentialWithClient(
  supabase: SupabaseClient<Database>,
  actor: CredentialActor,
  input: unknown,
): Promise<{
  ok: boolean;
  email?: string;
  errorKey?: CredentialActionErrorKey;
}> {
  const parsed = saveCredentialSchema.safeParse(input);
  if (!parsed.success) return { ok: false, errorKey: "invalidInput" };
  if (!actor.isActive) return { ok: false, errorKey: "forbidden" };

  const d = parsed.data;
  const encrypted = encryptSecret(d.password);

  const { error } = await supabase.rpc("upsert_student_credential", {
    p_student_id: d.studentId,
    p_email: d.email,
    p_encrypted_password: encrypted.ciphertext,
    p_iv: encrypted.iv,
    p_auth_tag: encrypted.authTag,
  });

  if (error) {
    const msg = error.message.toLowerCase();
    if (msg.includes("forbidden")) return { ok: false, errorKey: "forbidden" };
    if (msg.includes("not found")) return { ok: false, errorKey: "notFound" };
    return { ok: false, errorKey: "actionFailed" };
  }

  return { ok: true, email: d.email };
}
