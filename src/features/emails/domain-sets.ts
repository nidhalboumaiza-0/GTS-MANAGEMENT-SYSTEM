import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { extractUrlDomain, TRAINING_CENTER_KIND } from "@/features/universities";
import type { Database } from "@/lib/supabase/database.types";

/**
 * Loads known university domains and dismissed domains in parallel
 * so email reading panes and the daily digest never duplicate suggestions.
 */
export async function loadUniversityDomainSets(supabase: SupabaseClient<Database>): Promise<{
  knownDomains: Set<string>;
  dismissedDomains: Set<string>;
}> {
  const [uniRes, disRes] = await Promise.all([
    supabase.from("universities").select("website_url, email_domains").neq("kind", TRAINING_CENTER_KIND),
    supabase.from("dismissed_university_domains").select("domain"),
  ]);
  const knownDomains = new Set<string>();
  for (const row of uniRes.data ?? []) {
    const webDom = extractUrlDomain(row.website_url);
    if (webDom) knownDomains.add(webDom);
    for (const d of row.email_domains ?? []) {
      const clean = d.trim().toLowerCase();
      if (clean) knownDomains.add(clean);
    }
  }
  const dismissedDomains = new Set<string>(
    (disRes.data ?? []).map((r) => r.domain.trim().toLowerCase()).filter(Boolean),
  );
  return { knownDomains, dismissedDomains };
}
