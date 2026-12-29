import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { assertNoDbError, makeTestTag } from "../helpers/test-prefix";

export interface IsolatedCatalogFixture {
  c1Id: string;
  c2Id: string;
  c1Code: string;
  c2Code: string;
  licId: string;
  masId: string;
  licCode: string;
  masCode: string;
  docTypes: {
    bacId: string;
    idCardId: string;
    passportId: string;
    licenceDiplomaId: string;
    bacCode: string;
    idCardCode: string;
    passportCode: string;
    licenceDiplomaCode: string;
  };
  countryIds: string[];
  levelIds: string[];
  docTypeIds: string[];
  requirementIds: string[];
}

export async function createIsolatedCatalogFixture(
  adminService: SupabaseClient<Database>,
  tag: string,
  runId: number,
): Promise<IsolatedCatalogFixture> {
  const c1Code = makeTestTag(`c1_${tag}`, runId);
  const c2Code = makeTestTag(`c2_${tag}`, runId);
  const licCode = makeTestTag(`lic_${tag}`, runId);
  const masCode = makeTestTag(`mas_${tag}`, runId);

  const bacCode = makeTestTag(`bac_${tag}`, runId);
  const idCardCode = makeTestTag(`id_${tag}`, runId);
  const passportCode = makeTestTag(`pass_${tag}`, runId);
  const licenceDiplomaCode = makeTestTag(`dip_${tag}`, runId);

  const countriesRes = await adminService
    .from("countries")
    .insert([
      { code: c1Code, name_fr: `${c1Code}_fr`, name_en: `${c1Code}_en`, name_ar: `${c1Code}_ar`, is_active: true, sort_order: 901 },
      { code: c2Code, name_fr: `${c2Code}_fr`, name_en: `${c2Code}_en`, name_ar: `${c2Code}_ar`, is_active: true, sort_order: 902 },
    ])
    .select("id, code");
  assertNoDbError("createIsolatedCatalogFixture.countries", countriesRes.error);

  const levelsRes = await adminService
    .from("levels")
    .insert([
      { code: licCode, name_fr: `${licCode}_fr`, name_en: `${licCode}_en`, name_ar: `${licCode}_ar`, is_active: true, sort_order: 901 },
      { code: masCode, name_fr: `${masCode}_fr`, name_en: `${masCode}_en`, name_ar: `${masCode}_ar`, is_active: true, sort_order: 902 },
    ])
    .select("id, code");
  assertNoDbError("createIsolatedCatalogFixture.levels", levelsRes.error);

  const dtRes = await adminService
    .from("document_types")
    .insert([
      { code: bacCode, name_fr: `${bacCode}_fr`, name_en: `${bacCode}_en`, name_ar: `${bacCode}_ar`, is_active: true, sort_order: 901 },
      { code: idCardCode, name_fr: `${idCardCode}_fr`, name_en: `${idCardCode}_en`, name_ar: `${idCardCode}_ar`, is_active: true, sort_order: 902 },
      { code: passportCode, name_fr: `${passportCode}_fr`, name_en: `${passportCode}_en`, name_ar: `${passportCode}_ar`, is_active: true, sort_order: 903 },
      { code: licenceDiplomaCode, name_fr: `${licenceDiplomaCode}_fr`, name_en: `${licenceDiplomaCode}_en`, name_ar: `${licenceDiplomaCode}_ar`, is_active: true, sort_order: 904 },
    ])
    .select("id, code");
  assertNoDbError("createIsolatedCatalogFixture.document_types", dtRes.error);

  const cMap = new Map((countriesRes.data ?? []).map((r) => [r.code, r.id]));
  const lMap = new Map((levelsRes.data ?? []).map((r) => [r.code, r.id]));
  const dMap = new Map((dtRes.data ?? []).map((r) => [r.code, r.id]));

  const c1Id = cMap.get(c1Code)!;
  const c2Id = cMap.get(c2Code)!;
  const licId = lMap.get(licCode)!;
  const masId = lMap.get(masCode)!;
  const bacId = dMap.get(bacCode)!;
  const idCardId = dMap.get(idCardCode)!;
  const passportId = dMap.get(passportCode)!;
  const licenceDiplomaId = dMap.get(licenceDiplomaCode)!;

  const reqRows: Database["public"]["Tables"]["requirements"]["Insert"][] = [];
  for (const countryId of [c1Id, c2Id]) {
    for (const dtId of [bacId, idCardId, passportId]) {
      reqRows.push({ country_id: countryId, level_id: licId, document_type_id: dtId, needs_translation: false });
      reqRows.push({ country_id: countryId, level_id: masId, document_type_id: dtId, needs_translation: false });
    }
    reqRows.push({ country_id: countryId, level_id: masId, document_type_id: licenceDiplomaId, needs_translation: true });
  }

  const reqRes = await adminService.from("requirements").insert(reqRows).select("id");
  assertNoDbError("createIsolatedCatalogFixture.requirements", reqRes.error);

  return {
    c1Id, c2Id, c1Code, c2Code,
    licId, masId, licCode, masCode,
    docTypes: {
      bacId, idCardId, passportId, licenceDiplomaId,
      bacCode, idCardCode, passportCode, licenceDiplomaCode,
    },
    countryIds: [c1Id, c2Id],
    levelIds: [licId, masId],
    docTypeIds: [bacId, idCardId, passportId, licenceDiplomaId],
    requirementIds: (reqRes.data ?? []).map((r) => r.id),
  };
}
