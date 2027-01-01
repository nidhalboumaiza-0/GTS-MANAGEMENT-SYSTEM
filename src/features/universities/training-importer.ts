import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../../lib/supabase/database.types";
import { mapTrainingDomainLabel } from "./training-domain-map";
import {
  buildCentreDbPayload, buildDetailDbPayload, buildProgrammeDbPayload, centreDiffers, detailDiffers,
  loadTrainingContext, programmeDiffers, resolveCentreFieldLinks, type LoadedTrainingContext, type LooseRow, type UntypedDb,
} from "./training-importer-persist";
import { normalizeWebsiteHost, parseTrainingImportPayload, type NormalizedCentre, type NormalizedProgramme, type TrainingProblem } from "./training-parsers";

export const DEFAULT_TRAINING_SOURCE_NAME = "training_centers_all_countries.json";

export interface TrainingImportSummary {
  totalCentres: number; totalProgrammes: number; created: number; updated: number; unchanged: number;
  programmesCreated: number; programmesUpdated: number; programmesUnchanged: number;
  skippedHumanEdited: string[];
  missingProgrammes: Array<{ centre: string; sourceKey: string; name: string }>;
  relatedLinked: Array<{ centre: string; relatedUniversityId: string }>;
  byCountry: Record<string, number>;
  studentVisaCounts: { yes: number; no: number; unclear: number };
  nonEuCounts: { yes: number; no: number; unclear: number };
  unmappedLabels: string[];
  problems: TrainingProblem[];
}

function emptySummary(totalCentres: number, totalProgrammes: number, problems: TrainingProblem[]): TrainingImportSummary {
  return {
    totalCentres, totalProgrammes, created: 0, updated: 0, unchanged: 0,
    programmesCreated: 0, programmesUpdated: 0, programmesUnchanged: 0,
    skippedHumanEdited: [], missingProgrammes: [], relatedLinked: [], byCountry: {},
    studentVisaCounts: { yes: 0, no: 0, unclear: 0 }, nonEuCounts: { yes: 0, no: 0, unclear: 0 },
    unmappedLabels: [], problems,
  };
}

interface RunEnv { db: UntypedDb; dryRun: boolean; sourceName: string; ctx: LoadedTrainingContext; unmapped: Set<string>; summary: TrainingImportSummary; }

function resolveProgFieldId(prog: NormalizedProgramme, env: RunEnv): string | null {
  if (!prog.domainLabel) return null;
  const code = mapTrainingDomainLabel(prog.domainLabel);
  const fieldId = code ? (env.ctx.fieldIdByCode.get(code) ?? null) : null;
  if (!code || !fieldId) env.unmapped.add(prog.domainLabel);
  return fieldId;
}

async function upsertOneProgramme(env: RunEnv, centre: NormalizedCentre, univId: string, prog: NormalizedProgramme, existing: LooseRow | undefined) {
  const payload = buildProgrammeDbPayload(prog, univId, env.ctx.formationProLevelId, resolveProgFieldId(prog, env));
  if (!existing) {
    env.summary.programmesCreated += 1;
    if (env.dryRun) return;
    const { error } = await env.db.from("university_programs").insert({ ...payload, is_active: true });
    if (error) env.summary.problems.push({ centre: centre.name, country: centre.countryCode, reason: `prog insert: ${error.message}` });
    return;
  }
  if (!programmeDiffers(existing, payload)) { env.summary.programmesUnchanged += 1; return; }
  env.summary.programmesUpdated += 1;
  if (env.dryRun) return;
  const { error } = await env.db.from("university_programs").update(payload).eq("id", existing.id);
  if (error) env.summary.problems.push({ centre: centre.name, country: centre.countryCode, reason: `prog update: ${error.message}` });
}

async function syncProgrammes(env: RunEnv, centre: NormalizedCentre, univId: string) {
  const existingMap = env.ctx.existingProgsByUniv.get(univId) ?? new Map<string, LooseRow>();
  const seenKeys = new Set<string>();
  for (const prog of centre.programmes) {
    seenKeys.add(prog.sourceKey);
    await upsertOneProgramme(env, centre, univId, prog, existingMap.get(prog.sourceKey));
  }
  for (const [key, row] of existingMap.entries()) {
    if (!seenKeys.has(key)) env.summary.missingProgrammes.push({ centre: centre.name, sourceKey: key, name: String(row.name ?? "") });
  }
}

function centreHasChanges(env: RunEnv, existing: LooseRow, univPayload: LooseRow, detailPayload: LooseRow, fieldLinks: Array<{ studyFieldId: string; sourceLabel: string }>): boolean {
  const eid = existing.id as string;
  const existingFields = env.ctx.existingFieldsByUniv.get(eid) ?? new Set<string>();
  const fieldsDiffer = fieldLinks.length !== existingFields.size || fieldLinks.some((f) => !existingFields.has(f.studyFieldId));
  const levelMissing = !(env.ctx.existingLevelsByUniv.get(eid)?.has(env.ctx.formationProLevelId) ?? false);
  return fieldsDiffer || levelMissing || centreDiffers(existing, univPayload) || detailDiffers(env.ctx.existingDetailsById.get(eid), detailPayload);
}

async function upsertCentreRow(env: RunEnv, c: NormalizedCentre, countryId: string, relatedId: string | null, fieldLinks: Array<{ studyFieldId: string; sourceLabel: string }>): Promise<string | null> {
  const univPayload = buildCentreDbPayload(c, countryId, env.sourceName);
  const detailPayload = buildDetailDbPayload(c, relatedId);
  const existing = env.ctx.existingCentreByKey.get(c.sourceKey);
  if (!existing) {
    env.summary.created += 1;
    if (env.dryRun) return null;
    const { data, error } = await env.db.from("universities").insert({ ...univPayload, is_active: true }).select("id").single();
    if (error || !data) { env.summary.problems.push({ centre: c.name, country: c.countryCode, reason: error?.message ?? "insert failed" }); return null; }
    return data.id as string;
  }
  const eid = existing.id as string;
  if (!centreHasChanges(env, existing, univPayload, detailPayload, fieldLinks)) { env.summary.unchanged += 1; return eid; }
  env.summary.updated += 1;
  if (!env.dryRun) {
    const { error } = await env.db.from("universities").update(univPayload).eq("id", eid);
    if (error) env.summary.problems.push({ centre: c.name, country: c.countryCode, reason: error.message });
  }
  return eid;
}

async function syncCentreRelations(env: RunEnv, c: NormalizedCentre, univId: string, detailPayload: LooseRow, fieldLinks: Array<{ studyFieldId: string; sourceLabel: string }>) {
  if (env.dryRun) return;
  const { error } = await env.db.from("training_center_details").upsert({ university_id: univId, ...detailPayload }, { onConflict: "university_id" });
  if (error) env.summary.problems.push({ centre: c.name, country: c.countryCode, reason: `details: ${error.message}` });
  if (!(env.ctx.existingLevelsByUniv.get(univId)?.has(env.ctx.formationProLevelId) ?? false)) {
    await env.db.from("university_levels").upsert({ university_id: univId, level_id: env.ctx.formationProLevelId }, { onConflict: "university_id,level_id" });
  }
  const existingFields = env.ctx.existingFieldsByUniv.get(univId) ?? new Set<string>();
  for (const fl of fieldLinks) {
    if (!existingFields.has(fl.studyFieldId)) {
      await env.db.from("university_study_fields").upsert({ university_id: univId, study_field_id: fl.studyFieldId, source_label: fl.sourceLabel }, { onConflict: "university_id,study_field_id" });
    }
  }
}

async function processOneCentre(env: RunEnv, c: NormalizedCentre) {
  const upper = c.countryCode.toUpperCase();
  env.summary.byCountry[upper] = (env.summary.byCountry[upper] ?? 0) + 1;
  env.summary.studentVisaCounts[c.studentVisa] += 1;
  env.summary.nonEuCounts[c.acceptsNonEu] += 1;

  const countryId = env.ctx.countryByCode.get(c.countryCode);
  if (!countryId) { env.summary.problems.push({ centre: c.name, country: c.countryCode, reason: `Unknown country: ${c.countryCode}` }); return; }
  const existingId = env.ctx.existingCentreByKey.get(c.sourceKey)?.id as string | undefined;
  if (existingId && env.ctx.existingDetailsById.get(existingId)?.edited_by_human === true) { env.summary.skippedHumanEdited.push(c.sourceKey); return; }

  const host = normalizeWebsiteHost(c.websiteUrl);
  const relatedId = host ? (env.ctx.universityIdByHost.get(host) ?? null) : null;
  if (relatedId) env.summary.relatedLinked.push({ centre: c.name, relatedUniversityId: relatedId });

  const fieldLinks = resolveCentreFieldLinks(c, env.ctx.fieldIdByCode, env.unmapped);
  const univId = await upsertCentreRow(env, c, countryId, relatedId, fieldLinks);
  if (!univId) {
    for (const p of c.programmes) { resolveProgFieldId(p, env); env.summary.programmesCreated += 1; }
    return;
  }
  await syncCentreRelations(env, c, univId, buildDetailDbPayload(c, relatedId), fieldLinks);
  await syncProgrammes(env, c, univId);
}

export async function runTrainingCenterImport(opts: {
  supabase: SupabaseClient<Database>;
  rawJson: unknown;
  sourceName?: string;
  dryRun?: boolean;
}): Promise<TrainingImportSummary> {
  const { centres, problems } = parseTrainingImportPayload(opts.rawJson);
  const totalProgrammes = centres.reduce((sum, c) => sum + c.programmes.length, 0);
  const summary = emptySummary(centres.length, totalProgrammes, problems);
  const ctx = await loadTrainingContext(opts.supabase);
  const env: RunEnv = { db: opts.supabase as unknown as UntypedDb, dryRun: Boolean(opts.dryRun), sourceName: opts.sourceName ?? DEFAULT_TRAINING_SOURCE_NAME, ctx, unmapped: new Set<string>(), summary };
  for (const centre of centres) await processOneCentre(env, centre);
  summary.unmappedLabels = [...env.unmapped].sort();
  return summary;
}
