import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { isProtectedPermanentAccount } from "./lib/test-account-rules";
import {
  assertDevProjectUrl,
  evaluateDocTypeDeletionSafety,
  evaluateUniversityDeletionSafety,
  matchesStrictTestDocTypeCode,
  matchesStrictTestPdfTemplateName,
  matchesStrictTestUniversityName,
} from "./lib/test-leftover-rules";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const match = /^\s*([A-Za-z0-9_]+)\s*=\s*(.*)$/.exec(line);
    if (!match) continue;
    if (!process.env[match[1]]) {
      process.env[match[1]] = match[2].trim().replace(/^["']|["']$/g, "");
    }
  }
}

function must<T>(label: string, res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(`${label} failed: ${res.error.message}`);
  return res.data as T;
}

async function auditAndCleanDocTypes(sb: SupabaseClient<Database>, apply: boolean) {
  const docTypes = must("document_types", await sb.from("document_types").select("id, code, name_fr").order("code"));
  const candidates = docTypes.filter((d) => matchesStrictTestDocTypeCode(d.code));
  if (candidates.length === 0) {
    console.log("document_types matching strict test pattern: 0");
    console.log("student_documents pointing to deletable test types: 0");
    return;
  }
  const ids = candidates.map((c) => c.id);
  const [reqs, vReqs, sReqs, uReqs, stuDocs] = await Promise.all([
    sb.from("requirements").select("document_type_id").in("document_type_id", ids),
    sb.from("visa_requirements").select("document_type_id").in("document_type_id", ids),
    sb.from("scholarship_requirements").select("document_type_id").in("document_type_id", ids),
    sb.from("university_document_types").select("document_type_id").in("document_type_id", ids),
    sb.from("student_documents").select("id, document_type_id, status").in("document_type_id", ids),
  ]);
  const stuDocRows = must("student_documents", stuDocs);
  const stuDocIds = stuDocRows.map((r) => r.id);
  const docFiles = stuDocIds.length
    ? must("document_files", await sb.from("document_files").select("id, student_document_id").in("student_document_id", stuDocIds))
    : [];
  const docTypeByStuDoc = new Map(stuDocRows.map((r) => [r.id, r.document_type_id]));

  const deletableTypes: Array<{ id: string; code: string; name_fr: string }> = [];
  const deletableStuDocIds: string[] = [];
  for (const dt of candidates) {
    const myStuDocs = stuDocRows.filter((r) => r.document_type_id === dt.id);
    const nonMissing = [...new Set(myStuDocs.filter((r) => r.status !== "missing").map((r) => r.status))];
    const myFilesCount = docFiles.filter((f) => docTypeByStuDoc.get(f.student_document_id) === dt.id).length;
    const verdict = evaluateDocTypeDeletionSafety({
      inRequirementsCount: must("requirements", reqs).filter((r) => r.document_type_id === dt.id).length,
      inVisaRequirementsCount: must("visa_requirements", vReqs).filter((r) => r.document_type_id === dt.id).length,
      inScholarshipRequirementsCount: must("scholarship_requirements", sReqs).filter((r) => r.document_type_id === dt.id).length,
      inUniversityDocTypesCount: must("university_document_types", uReqs).filter((r) => r.document_type_id === dt.id).length,
      filesCount: myFilesCount,
      nonMissingStatuses: nonMissing,
    });
    if (!verdict.allowed) {
      console.log(`  [REFUSED document_type] ${dt.code} ("${dt.name_fr}"): ${verdict.reasons.join("; ")}`);
      continue;
    }
    deletableTypes.push(dt);
    for (const sd of myStuDocs) deletableStuDocIds.push(sd.id);
  }

  console.log(`document_types to delete: ${deletableTypes.length} (of ${docTypes.length} total; keeping ${docTypes.length - deletableTypes.length} real types)`);
  console.log(`  codes: ${deletableTypes.map((d) => d.code).join(", ")}`);
  console.log(`empty missing student_documents lines to delete: ${deletableStuDocIds.length}`);

  if (apply && deletableTypes.length > 0) {
    for (let i = 0; i < deletableStuDocIds.length; i += 100) {
      const batch = deletableStuDocIds.slice(i, i + 100);
      const delSd = await sb.from("student_documents").delete().in("id", batch);
      if (delSd.error) throw new Error(`student_documents delete failed: ${delSd.error.message}`);
    }
    const appDocsDel = await sb.from("application_documents").delete().in("document_type_id", deletableTypes.map((d) => d.id));
    if (appDocsDel.error) throw new Error(`application_documents delete failed: ${appDocsDel.error.message}`);
    const delDt = await sb.from("document_types").delete().in("id", deletableTypes.map((d) => d.id));
    if (delDt.error) throw new Error(`document_types delete failed: ${delDt.error.message}`);
  }
}

async function auditAndCleanUniversities(sb: SupabaseClient<Database>, apply: boolean) {
  const univs = must("universities", await sb.from("universities").select("id, name").order("name"));
  const candidates = univs.filter((u) => matchesStrictTestUniversityName(u.name));
  if (candidates.length === 0) {
    console.log("universities matching strict test pattern: 0");
    return;
  }
  const ids = candidates.map((u) => u.id);
  const [apps, contacts, reports, favs, schols, progs] = await Promise.all([
    sb.from("applications").select("id, university_id").in("university_id", ids),
    sb.from("university_contacts").select("id, university_id").in("university_id", ids),
    sb.from("university_reports").select("id, university_id").in("university_id", ids),
    sb.from("university_favourites").select("user_id, university_id").in("university_id", ids),
    sb.from("scholarships").select("id, university_id").in("university_id", ids),
    sb.from("university_programs").select("id, university_id").in("university_id", ids),
  ]);
  const appRows = must("applications", apps);
  const appIds = appRows.map((a) => a.id);
  const feeRows = appIds.length
    ? must("application_fees", await sb.from("application_fees").select("id, application_id").in("application_id", appIds))
    : [];
  const appUniMap = new Map(appRows.map((a) => [a.id, a.university_id]));

  const deletable: Array<{ id: string; name: string }> = [];
  for (const u of candidates) {
    const uFavs = must("university_favourites", favs).filter((f) => f.university_id === u.id);
    const realFavs = uFavs.filter((f) => isProtectedPermanentAccount({ id: f.user_id }) || Boolean(f.user_id));
    const verdict = evaluateUniversityDeletionSafety({
      applicationsCount: appRows.filter((a) => a.university_id === u.id).length,
      feesCount: feeRows.filter((f) => appUniMap.get(f.application_id) === u.id).length,
      contactsCount: must("university_contacts", contacts).filter((c) => c.university_id === u.id).length,
      reportsCount: must("university_reports", reports).filter((r) => r.university_id === u.id).length,
      realFavouritesCount: realFavs.length,
      scholarshipsCount: must("scholarships", schols).filter((s) => s.university_id === u.id).length,
    });
    if (!verdict.allowed) {
      console.log(`  [REFUSED university] "${u.name}": ${verdict.reasons.join("; ")}`);
      continue;
    }
    deletable.push(u);
  }

  console.log(`universities to delete: ${deletable.length} (of ${univs.length} total; keeping ${univs.length - deletable.length} real catalog entries)`);
  console.log(`  names: ${deletable.map((u) => u.name).join(", ")}`);

  if (apply && deletable.length > 0) {
    const delIds = deletable.map((u) => u.id);
    const progIds = must("university_programs", progs).filter((p) => delIds.includes(p.university_id)).map((p) => p.id);
    if (progIds.length > 0) {
      must("catalog_suggestions(program)", await sb.from("catalog_suggestions").delete().eq("entity_type", "program").in("entity_id", progIds));
    }
    must("catalog_suggestions(university)", await sb.from("catalog_suggestions").delete().eq("entity_type", "university").in("entity_id", delIds));
    must("university_translations", await sb.from("university_translations").delete().in("university_id", delIds));
    must("university_programs", await sb.from("university_programs").delete().in("university_id", delIds));
    must("university_levels", await sb.from("university_levels").delete().in("university_id", delIds));
    must("university_study_fields", await sb.from("university_study_fields").delete().in("university_id", delIds));
    must("university_document_types", await sb.from("university_document_types").delete().in("university_id", delIds));
    must("universities.delete", await sb.from("universities").delete().in("id", delIds));
  }
}

async function auditAndCleanPdfTemplates(sb: SupabaseClient<Database>, apply: boolean) {
  const tpls = must("pdf_form_templates", await sb.from("pdf_form_templates").select("id, name, storage_path").order("name"));
  const candidates = tpls.filter((t) => matchesStrictTestPdfTemplateName(t.name));
  if (candidates.length === 0) {
    console.log("pdf_form_templates matching strict test pattern: 0");
    return;
  }
  const savedForms = must(
    "student_saved_forms",
    await sb.from("student_saved_forms").select("id, template_id").in("template_id", candidates.map((c) => c.id)),
  );
  const deletable = candidates.filter((t) => {
    const used = savedForms.filter((sf) => sf.template_id === t.id).length;
    if (used > 0) {
      console.log(`  [REFUSED pdf_form_template] "${t.name}": has student_saved_forms (${used})`);
      return false;
    }
    return true;
  });
  console.log(`pdf_form_templates to delete: ${deletable.length} (${deletable.map((t) => t.name).join(", ")})`);
  if (apply && deletable.length > 0) {
    const paths = deletable.map((t) => t.storage_path).filter(Boolean);
    must("pdf_form_templates.delete", await sb.from("pdf_form_templates").delete().in("id", deletable.map((t) => t.id)));
    if (paths.length > 0) {
      const stRes = await sb.storage.from("pdf-templates").remove(paths);
      if (stRes.error) throw new Error(`pdf-templates storage remove failed: ${stRes.error.message}`);
    }
  }
}

async function main() {
  loadEnvLocal();
  const apply = process.argv.includes("--apply");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  assertDevProjectUrl(url);
  if (!secret) throw new Error("Missing SUPABASE_SECRET_KEY");

  const sb = createClient<Database>(url!, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  console.log(`=== Test Leftovers Cleanup (${apply ? "APPLY MODE" : "DRY RUN"}) on qefnicuuhtnakbuiujuq ===`);
  await auditAndCleanDocTypes(sb, apply);
  await auditAndCleanUniversities(sb, apply);
  await auditAndCleanPdfTemplates(sb, apply);
  await auditAndCleanZzTestScholarships(sb, apply);
  console.log(apply ? "=== Cleanup applied cleanly ===" : "=== Dry run complete (pass --apply to delete) ===");
}

async function auditAndCleanZzTestScholarships(sb: SupabaseClient<Database>, apply: boolean) {
  const schols = must("scholarships", await sb.from("scholarships").select("id, name").ilike("name", "zz_test_%"));
  const strict = schols.filter((s) => /^zz_test_[a-z0-9_]+_\d{13}$/.test(s.name));
  if (strict.length === 0) return;
  const sFiles = must("student_files", await sb.from("student_files").select("id, scholarship_id").in("scholarship_id", strict.map((s) => s.id)));
  const deletable = strict.filter((s) => {
    const used = sFiles.filter((f) => f.scholarship_id === s.id).length;
    if (used > 0) {
      console.log(`  [REFUSED scholarship] "${s.name}": has student_files (${used})`);
      return false;
    }
    return true;
  });
  console.log(`zz_test scholarships to delete: ${deletable.length} (${deletable.map((s) => s.name).join(", ")})`);
  if (apply && deletable.length > 0) {
    const ids = deletable.map((s) => s.id);
    must("scholarship_requirements.delete", await sb.from("scholarship_requirements").delete().in("scholarship_id", ids));
    must("scholarships.delete", await sb.from("scholarships").delete().in("id", ids));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
