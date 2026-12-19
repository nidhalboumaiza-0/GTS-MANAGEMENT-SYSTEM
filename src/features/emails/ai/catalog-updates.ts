import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { syncAutoContactAndDomain } from "./catalog-contacts-sync";
import {
  extractDomain,
  loadBlockedSenderContext,
  resolveMatchedUniversity,
} from "./catalog-university-match";
import {
  emitScholarshipSuggestions,
  emitUniversitySuggestions,
  emitVisaRuleSuggestions,
} from "./catalog-suggestions-emit";
import type { EmailClassificationOutput } from "./schemas";

export async function processCatalogFromEmailClassification(params: {
  admin: SupabaseClient<Database>;
  emailId: string;
  studentId: string;
  sender: string;
  defaultApplicationId: string | null;
  applications: Array<{ id: string; universityId: string; universityName: string }>;
  classification: EmailClassificationOutput;
  modelUsed: string;
  blockedSenderEmails?: string[];
  env?: Record<string, string | undefined>;
}) {
  const { admin, emailId, studentId, sender, classification } = params;
  const senderDomain = extractDomain(sender);
  const [univ, safety] = await Promise.all([
    resolveMatchedUniversity({
      admin, senderDomain, applications: params.applications,
      defaultApplicationId: params.defaultApplicationId, extractedUniversityName: classification.extracted.universityName,
    }),
    loadBlockedSenderContext({ admin, studentId, extraBlockedEmails: params.blockedSenderEmails, env: params.env }),
  ]);

  if (univ) {
    await syncAutoContactAndDomain({
      admin, univ, sender, senderDomain, safety, emailId, studentId,
      confidence: classification.confidence, model: params.modelUsed, catalog: classification.catalog ?? null,
    });
    if (classification.catalog) await emitUniversitySuggestions(admin, univ, emailId, classification.catalog);
  }

  await emitVisaRuleSuggestions(admin, studentId, emailId, classification.catalog ?? null);
  await emitScholarshipSuggestions(admin, {
    studentId, universityId: univ?.id ?? null, emailId, summary: classification.summary, cat: classification.catalog ?? null,
  });
}
