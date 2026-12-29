import { describe, expect, it } from "vitest";
import { countTestPrefixLeftovers } from "../helpers/test-prefix";
import { createAdminServiceClient } from "./rls-test-helpers";

describe("Post-RLS zero test-prefix leftovers invariant", () => {
  it("leaves zero zz_test_ rows or ephemeral test auth users after the RLS suite", async () => {
    const adminService = createAdminServiceClient();
    const report = await countTestPrefixLeftovers(adminService);
    expect(report).toEqual({
      total: 0,
      byTable: {
        countries: 0,
        levels: 0,
        document_types: 0,
        study_fields: 0,
        universities: 0,
        university_programs: 0,
        visa_types: 0,
        scholarships: 0,
        pdf_form_templates: 0,
        reply_templates: 0,
        dismissed_university_domains: 0,
        students: 0,
        emails: 0,
        chat_threads: 0,
        auth_users: 0,
      },
    });
  }, 30_000);
});
