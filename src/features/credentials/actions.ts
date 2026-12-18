"use server";

import { revalidatePath } from "next/cache";
import { routing } from "@/i18n/routing";
import { requireUser } from "@/lib/auth";
import { revealCredentialSchema, saveCredentialSchema } from "./schemas";
import {
  revealStudentCredentialWithClient,
  saveStudentCredentialWithClient,
} from "./service";

function revalidateCredentialPaths(studentId: string) {
  for (const loc of routing.locales) {
    revalidatePath(`/${loc}/students/${studentId}`);
    revalidatePath(`/${loc}/activity`);
  }
}

export async function revealStudentCredentialAction(input: unknown) {
  const parsed = revealCredentialSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, errorKey: "invalidInput" as const };

  const session = await requireUser({ mode: "action", locale: parsed.data.locale });
  const res = await revealStudentCredentialWithClient(
    session.supabase,
    { id: session.user.id, isActive: session.profile.is_active },
    parsed.data,
  );

  if (res.ok) {
    revalidateCredentialPaths(parsed.data.studentId);
  }
  return res;
}

export async function saveStudentCredentialAction(input: unknown) {
  const parsed = saveCredentialSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, errorKey: "invalidInput" as const };

  const session = await requireUser({ mode: "action", locale: parsed.data.locale });
  const res = await saveStudentCredentialWithClient(
    session.supabase,
    { id: session.user.id, isActive: session.profile.is_active },
    parsed.data,
  );

  if (res.ok) {
    revalidateCredentialPaths(parsed.data.studentId);
  }
  return res;
}
