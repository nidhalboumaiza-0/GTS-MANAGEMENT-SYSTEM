import { expect, test } from "@playwright/test";
import { countTestPrefixLeftovers } from "../helpers/test-prefix";
import { createServiceClient } from "./helpers/staff-audit-setup";

test.describe("Post-E2E zero test-prefix leftovers invariant", () => {
  test("leaves zero zz_test_ rows or ephemeral test auth users after the E2E suite", async () => {
    const adminService = createServiceClient();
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
  });
});
