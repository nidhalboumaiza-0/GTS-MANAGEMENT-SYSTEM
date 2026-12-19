"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { routing, type AppLocale } from "@/i18n/routing";
import { requireAdmin } from "@/lib/auth";
import type { Json } from "@/lib/supabase/database.types";

const localeEnum = z.enum(routing.locales);
const optTrim = (max: number) => z.string().trim().max(max).optional().or(z.literal(""));

const saveContactSchema = z
  .object({
    contactId: z.string().uuid().optional(),
    universityId: z.string().uuid(),
    office: optTrim(160),
    personName: optTrim(160),
    role: optTrim(160),
    email: z.union([z.literal(""), z.string().trim().email().max(200)]).optional(),
    phone: optTrim(80),
    locale: localeEnum,
  })
  .refine((v) => Boolean(v.email?.trim() || v.phone?.trim() || v.personName?.trim() || v.office?.trim()), {
    message: "invalidInput",
  });

const toggleContactSchema = z.object({
  contactId: z.string().uuid(),
  universityId: z.string().uuid(),
  isActive: z.boolean(),
  locale: localeEnum,
});

function revalidateUniversityContactPaths(universityId: string) {
  for (const loc of routing.locales) {
    revalidatePath(`/${loc}/universities/${universityId}`);
  }
}

function extractDomain(email: string | null): string | null {
  if (!email) return null;
  const at = email.indexOf("@");
  return at === -1 ? null : email.slice(at + 1).toLowerCase();
}

async function persistContactRecord(input: {
  supabase: Awaited<ReturnType<typeof requireAdmin>>["supabase"];
  contactId?: string;
  universityId: string;
  payload: {
    office: string | null;
    person_name: string | null;
    role: string | null;
    email: string | null;
    phone: string | null;
    email_domain: string | null;
  };
}): Promise<boolean> {
  if (input.contactId) {
    const { error } = await input.supabase
      .from("university_contacts")
      .update(input.payload)
      .eq("id", input.contactId)
      .eq("university_id", input.universityId);
    if (error) return false;
    await input.supabase.rpc("log_activity", {
      p_action: "catalog_contact_updated",
      p_entity: "university_contacts",
      p_entity_id: input.contactId,
      p_details: { university_id: input.universityId, email: input.payload.email } as Json,
    });
    return true;
  }

  const { data: created, error } = await input.supabase
    .from("university_contacts")
    .insert({ ...input.payload, university_id: input.universityId, created_by_ai: false })
    .select("id")
    .single();
  if (error || !created) return false;
  await input.supabase.rpc("log_activity", {
    p_action: "catalog_contact_added",
    p_entity: "university_contacts",
    p_entity_id: created.id,
    p_details: { university_id: input.universityId, email: input.payload.email } as Json,
  });
  return true;
}

function normalizeContactPayload(data: z.infer<typeof saveContactSchema>) {
  const cleanEmail = data.email?.trim().toLowerCase() || null;
  return {
    office: data.office?.trim() || null,
    person_name: data.personName?.trim() || null,
    role: data.role?.trim() || null,
    email: cleanEmail,
    phone: data.phone?.trim() || null,
    email_domain: extractDomain(cleanEmail),
  };
}

export async function saveUniversityContactAction(input: {
  contactId?: string;
  universityId: string;
  office?: string;
  personName?: string;
  role?: string;
  email?: string;
  phone?: string;
  locale: AppLocale;
}): Promise<{ ok?: boolean; errorKey?: "invalidInput" | "actionFailed" }> {
  const parsed = saveContactSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireAdmin({ mode: "action", locale: parsed.data.locale });
  const saved = await persistContactRecord({
    supabase: session.supabase,
    contactId: parsed.data.contactId,
    universityId: parsed.data.universityId,
    payload: normalizeContactPayload(parsed.data),
  });
  if (!saved) return { errorKey: "actionFailed" };

  revalidateUniversityContactPaths(parsed.data.universityId);
  return { ok: true };
}

export async function setUniversityContactActiveAction(input: {
  contactId: string;
  universityId: string;
  isActive: boolean;
  locale: AppLocale;
}): Promise<{ ok?: boolean; errorKey?: "invalidInput" | "actionFailed" }> {
  const parsed = toggleContactSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireAdmin({ mode: "action", locale: parsed.data.locale });
  const { error } = await session.supabase
    .from("university_contacts")
    .update({ is_active: parsed.data.isActive })
    .eq("id", parsed.data.contactId)
    .eq("university_id", parsed.data.universityId);
  if (error) return { errorKey: "actionFailed" };

  await session.supabase.rpc("log_activity", {
    p_action: parsed.data.isActive ? "catalog_contact_updated" : "catalog_contact_deactivated",
    p_entity: "university_contacts",
    p_entity_id: parsed.data.contactId,
    p_details: { university_id: parsed.data.universityId, is_active: parsed.data.isActive } as Json,
  });

  revalidateUniversityContactPaths(parsed.data.universityId);
  return { ok: true };
}
