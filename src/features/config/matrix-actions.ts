"use server";

import { requireAdmin } from "@/lib/auth";
import { revalidateConfigRoutes, type ConfigActionResult } from "./action-helpers";
import {
  copyRequirementsSchema,
  saveMatrixSchema,
  updateSettingsSchema,
  type CopyRequirementsInput,
  type SaveMatrixInput,
  type UpdateSettingsInput,
} from "./schemas";

export async function saveMatrixRequirementsAction(
  input: SaveMatrixInput,
): Promise<ConfigActionResult> {
  const parsed = saveMatrixSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const { countryId, levelId, items, locale } = parsed.data;
  const session = await requireAdmin({ locale, mode: "action" });

  const { data, error } = await session.supabase.rpc(
    "save_country_level_requirements",
    {
      p_country_id: countryId,
      p_level_id: levelId,
      p_items: items.map((item) => ({
        document_type_id: item.documentTypeId,
        needs_translation: item.needsTranslation,
      })),
    },
  );

  if (error) return { errorKey: "actionFailed" };

  revalidateConfigRoutes();
  const payload = (data ?? {}) as Record<string, unknown>;
  return {
    ok: true,
    affectedOpenStudents: Number(payload.affected_open_students ?? 0),
  };
}

export async function copyRequirementsAction(
  input: CopyRequirementsInput,
): Promise<ConfigActionResult> {
  const parsed = copyRequirementsSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const { sourceCountryId, sourceLevelId, mode, targets, locale } = parsed.data;
  const session = await requireAdmin({ locale, mode: "action" });

  const { data, error } = await session.supabase.rpc("copy_requirements", {
    p_source_country_id: sourceCountryId,
    // PostgREST expects explicit SQL null for whole-country copy; generated type omits nullability without DEFAULT
    p_source_level_id: sourceLevelId as unknown as string,
    p_mode: mode,
    p_targets: targets.map((t) => ({
      country_id: t.countryId,
      level_id: t.levelId,
    })),
  });

  if (error) {
    if (error.message.includes("No valid target")) {
      return { errorKey: "invalidTarget" };
    }
    return { errorKey: "actionFailed" };
  }

  revalidateConfigRoutes();
  const payload = (data ?? {}) as Record<string, unknown>;
  return {
    ok: true,
    summary: {
      targetsCount: Number(payload.targets_count ?? 0),
      added: Number(payload.added ?? 0),
      updated: Number(payload.updated ?? 0),
      removed: Number(payload.removed ?? 0),
      affectedOpenStudents: Number(payload.affected_open_students ?? 0),
    },
  };
}

export async function updateAgencySettingsAction(
  input: UpdateSettingsInput,
): Promise<ConfigActionResult> {
  const parsed = updateSettingsSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const {
    summaryLanguage,
    passportExpiryWarningMonths,
    emailRetentionMonths,
    emailSyncStartDays,
    aiDailyLimitPerUser,
    aiMonthlyBudgetUsd,
    aiChatDailyLimitPerUser,
    aiChatMaxAnswerTokens,
    aiChatMaxDraftTokens,
    aiChatMemoryLimitTokens,
    catalogWebsiteCheckEnabled,
    studentPortalEnabled,
    studentPortalAllowFiles,
    studentPortalAllowPayments,
    studentPortalContactText,
    locale,
  } = parsed.data;
  const session = await requireAdmin({ locale, mode: "action" });
  const now = new Date().toISOString();

  const agencyId = session.profile.agency_id;
  const rows = [
    { agency_id: agencyId, key: "summary_language", value: summaryLanguage, updated_at: now },
    { agency_id: agencyId, key: "passport_expiry_warning_months", value: passportExpiryWarningMonths, updated_at: now },
    { agency_id: agencyId, key: "email_retention_months", value: emailRetentionMonths, updated_at: now },
    { agency_id: agencyId, key: "email_sync_start_days", value: emailSyncStartDays, updated_at: now },
    { agency_id: agencyId, key: "ai_daily_limit_per_user", value: aiDailyLimitPerUser, updated_at: now },
    { agency_id: agencyId, key: "ai_monthly_budget_usd", value: aiMonthlyBudgetUsd, updated_at: now },
    { agency_id: agencyId, key: "ai_chat_daily_limit_per_user", value: aiChatDailyLimitPerUser, updated_at: now },
    { agency_id: agencyId, key: "ai_chat_max_answer_tokens", value: aiChatMaxAnswerTokens, updated_at: now },
    { agency_id: agencyId, key: "ai_chat_max_draft_tokens", value: aiChatMaxDraftTokens, updated_at: now },
    { agency_id: agencyId, key: "ai_chat_memory_limit_tokens", value: aiChatMemoryLimitTokens, updated_at: now },
    { agency_id: agencyId, key: "catalog_website_check_enabled", value: catalogWebsiteCheckEnabled, updated_at: now },
    { agency_id: agencyId, key: "student_portal_enabled", value: studentPortalEnabled, updated_at: now },
    { agency_id: agencyId, key: "student_portal_allow_files", value: studentPortalAllowFiles, updated_at: now },
    { agency_id: agencyId, key: "student_portal_allow_payments", value: studentPortalAllowPayments, updated_at: now },
    { agency_id: agencyId, key: "student_portal_contact_text", value: studentPortalContactText, updated_at: now },
  ];

  const { error } = await session.supabase
    .from("app_settings")
    .upsert(rows, { onConflict: "agency_id,key" });

  if (error) return { errorKey: "actionFailed" };
  revalidateConfigRoutes();
  return { ok: true };
}
