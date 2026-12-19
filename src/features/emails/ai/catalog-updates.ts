import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { syncAutoContactAndDomain } from "./catalog-contacts-sync";
import { extractDomain, resolveMatchedUniversity } from "./catalog-university-match";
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
}) {
  const senderDomain = extractDomain(params.sender);
  const univ = await resolveMatchedUniversity({
    admin: params.admin,
    senderDomain,
    applications: params.applications,
    defaultApplicationId: params.defaultApplicationId,
    extractedUniversityName: params.classification.extracted.universityName,
  });

  if (univ) {
    await syncAutoContactAndDomain({
      admin: params.admin,
      univ,
      sender: params.sender,
      senderDomain,
      emailId: params.emailId,
      studentId: params.studentId,
      confidence: params.classification.confidence,
      model: params.modelUsed,
      catalog: params.classification.catalog ?? null,
    });
    if (params.classification.catalog) {
      await emitUniversitySuggestions(params.admin, univ, params.emailId, params.classification.catalog);
    }
  }

  await emitVisaRuleSuggestions(params.admin, params.studentId, params.emailId, params.classification.catalog ?? null);
  await emitScholarshipSuggestions(params.admin, {
    studentId: params.studentId,
    universityId: univ?.id ?? null,
    emailId: params.emailId,
    summary: params.classification.summary,
    cat: params.classification.catalog ?? null,
  });
}
