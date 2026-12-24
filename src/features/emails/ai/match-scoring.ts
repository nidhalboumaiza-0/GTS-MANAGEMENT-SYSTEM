import { AI_MATCH_AUTO_LINK_THRESHOLD, type StudentIdentifierExtraction } from "./schemas";
import { hashPassportForMatch, normalizePassportForMatch } from "./match-redact";

export { hashPassportForMatch, normalizePassportForMatch, redactIdentifiersForAi, type RedactedMatchInput } from "./match-redact";

export type MatchReasonCode =
  | "same_passport"
  | "same_reference"
  | "same_name_and_university"
  | "same_name";

export interface MatchStudentRecord {
  id: string;
  firstName: string;
  lastName: string;
  nameAr: string | null;
  passportNumber: string | null;
  countryCode?: string | null;
}

export interface MatchApplicationRecord {
  id: string;
  studentId: string;
  universityName: string;
  programName: string | null;
  referenceText?: string | null;
}

export interface EmailAiMatchCandidate {
  studentId: string;
  studentName: string;
  applicationId: string | null;
  universityName: string | null;
  score: number;
  tier: "sure" | "likely" | "weak";
  reasons: MatchReasonCode[];
  nameConflict?: boolean;
}

function normalizeTextForMatch(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[\u064B-\u065F\u0640]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06FF\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenizeName(raw: string | null | undefined): string[] {
  const norm = normalizeTextForMatch(raw);
  if (!norm) return [];
  return [...new Set(norm.split(" ").filter((w) => w.length >= 2))];
}

function wordSubsetMatch(tokensA: string[], tokensB: string[]): boolean {
  if (tokensA.length < 2 || tokensB.length < 2) return false;
  const [shorter, longer] = tokensA.length <= tokensB.length ? [tokensA, tokensB] : [tokensB, tokensA];
  const longerSet = new Set(longer);
  return shorter.every((w) => longerSet.has(w));
}

function doesNameMatchStudent(extracted: StudentIdentifierExtraction, student: MatchStudentRecord): boolean {
  const stuLat = tokenizeName(`${student.firstName} ${student.lastName}`);
  const stuAr = tokenizeName(student.nameAr);
  const exLat = tokenizeName(extracted.fullNameLatin);
  const exAr = tokenizeName(extracted.fullNameArabic);
  return wordSubsetMatch(exLat, stuLat) || wordSubsetMatch(exAr, stuAr);
}

function hasExtractedName(extracted: StudentIdentifierExtraction): boolean {
  return tokenizeName(extracted.fullNameLatin).length >= 2 || tokenizeName(extracted.fullNameArabic).length >= 2;
}

function findMatchingUniversityApp(
  apps: MatchApplicationRecord[],
  extracted: StudentIdentifierExtraction,
): MatchApplicationRecord | null {
  const uniNeedle = normalizeTextForMatch(extracted.universityName);
  if (!uniNeedle || uniNeedle.length < 3) return null;
  const matches = apps.filter((a) => {
    const u = normalizeTextForMatch(a.universityName);
    return u && (u.includes(uniNeedle) || uniNeedle.includes(u));
  });
  return matches.length === 1 ? matches[0] : null;
}

function collectReferenceTokens(extracted: StudentIdentifierExtraction): Set<string> {
  const out = new Set<string>();
  const rawList = [...(extracted.referenceNumbers ?? []), extracted.appointmentNumber ?? ""];
  for (const r of rawList) {
    const clean = normalizePassportForMatch(r);
    if (clean.length >= 5) out.add(clean);
  }
  return out;
}

function findReferenceApp(apps: MatchApplicationRecord[], refTokens: Set<string>): MatchApplicationRecord | null {
  if (refTokens.size === 0) return null;
  return apps.find((a) => {
    const refNorm = normalizePassportForMatch(a.referenceText);
    return refNorm.length >= 6 && /\d/.test(refNorm) && refTokens.has(refNorm);
  }) ?? null;
}

function tierForScore(score: number): EmailAiMatchCandidate["tier"] {
  if (score >= AI_MATCH_AUTO_LINK_THRESHOLD) return "sure";
  return score >= 0.7 ? "likely" : "weak";
}

function resolveIdMatch(
  student: MatchStudentRecord,
  apps: MatchApplicationRecord[],
  targetPassportHashes: Set<string>,
  refTokens: Set<string>,
  knownRefAppId: string | null | undefined,
) {
  const reasons: MatchReasonCode[] = [];
  let score = 0;
  const stuHash = hashPassportForMatch(student.passportNumber);
  if (stuHash && targetPassportHashes.has(stuHash)) { reasons.push("same_passport"); score = 0.98; }
  const refApp = findReferenceApp(apps, refTokens);
  if (refApp || knownRefAppId !== undefined) { reasons.push("same_reference"); score = Math.max(score, 0.95); }
  return { reasons, score, refApp };
}

function collectMatchSignals(
  student: MatchStudentRecord,
  apps: MatchApplicationRecord[],
  extracted: StudentIdentifierExtraction,
  targetPassportHashes: Set<string>,
  refTokens: Set<string>,
  knownRefAppId: string | null | undefined,
) {
  const base = resolveIdMatch(student, apps, targetPassportHashes, refTokens, knownRefAppId);
  const nameMatch = doesNameMatchStudent(extracted, student);
  const uniApp = nameMatch ? findMatchingUniversityApp(apps, extracted) : null;
  let score = base.score;
  if (nameMatch) { base.reasons.push(uniApp ? "same_name_and_university" : "same_name"); score = Math.max(score, uniApp ? 0.78 : 0.45); }
  const nameConflict = score >= 0.95 && hasExtractedName(extracted) && !nameMatch;
  if (nameConflict) score = Math.min(score, 0.85);
  const fallbackApp = knownRefAppId ? apps.find((a) => a.id === knownRefAppId) : null;
  return { reasons: base.reasons, score, nameConflict, matchedApp: base.refApp ?? fallbackApp ?? uniApp };
}

function buildLookupMaps(params: {
  extracted: StudentIdentifierExtraction;
  applications: MatchApplicationRecord[];
  preExtractedPassportHashes?: string[];
  preExtractedRefTokens?: string[];
  knownReferenceMatches?: Array<{ studentId: string; applicationId: string | null }>;
}) {
  const targetPassportHashes = new Set<string>(params.preExtractedPassportHashes ?? []);
  const extractedHash = hashPassportForMatch(params.extracted.passportNumber);
  if (extractedHash) targetPassportHashes.add(extractedHash);
  const refTokens = collectReferenceTokens(params.extracted);
  for (const r of params.preExtractedRefTokens ?? []) refTokens.add(normalizePassportForMatch(r));
  const appsByStudent = new Map<string, MatchApplicationRecord[]>();
  for (const app of params.applications) {
    const list = appsByStudent.get(app.studentId) ?? [];
    list.push(app);
    appsByStudent.set(app.studentId, list);
  }
  const refByStudent = new Map<string, string | null>();
  for (const rm of params.knownReferenceMatches ?? []) refByStudent.set(rm.studentId, rm.applicationId);
  return { targetPassportHashes, refTokens, appsByStudent, refByStudent };
}

function scoreSingleStudent(
  student: MatchStudentRecord,
  apps: MatchApplicationRecord[],
  extracted: StudentIdentifierExtraction,
  targetPassportHashes: Set<string>,
  refTokens: Set<string>,
  knownRefAppId: string | null | undefined,
): EmailAiMatchCandidate | null {
  const { reasons, score, nameConflict, matchedApp } = collectMatchSignals(student, apps, extracted, targetPassportHashes, refTokens, knownRefAppId);
  if (reasons.length === 0) return null;
  return {
    studentId: student.id,
    studentName: `${student.firstName} ${student.lastName}`.trim(),
    applicationId: matchedApp?.id ?? null,
    universityName: matchedApp?.universityName ?? null,
    score,
    tier: tierForScore(score),
    reasons,
    ...(nameConflict ? { nameConflict: true } : {}),
  };
}

export function scoreStudentCandidates(params: {
  extracted: StudentIdentifierExtraction;
  students: MatchStudentRecord[];
  applications: MatchApplicationRecord[];
  preExtractedPassportHashes?: string[];
  preExtractedRefTokens?: string[];
  knownReferenceMatches?: Array<{ studentId: string; applicationId: string | null }>;
}): EmailAiMatchCandidate[] {
  const { targetPassportHashes, refTokens, appsByStudent, refByStudent } = buildLookupMaps(params);
  const scored: EmailAiMatchCandidate[] = [];
  for (const student of params.students) {
    const knownRefAppId = refByStudent.has(student.id) ? refByStudent.get(student.id) : undefined;
    const cand = scoreSingleStudent(student, appsByStudent.get(student.id) ?? [], params.extracted, targetPassportHashes, refTokens, knownRefAppId);
    if (cand) scored.push(cand);
  }
  return scored.sort((a, b) => b.score - a.score || a.studentName.localeCompare(b.studentName)).slice(0, 3);
}

export function pickAutoLinkCandidate(candidates: EmailAiMatchCandidate[]): EmailAiMatchCandidate | null {
  if (candidates.length === 0) return null;
  if (candidates.some((c) => c.nameConflict)) return null;
  const top = candidates[0];
  if (top.tier !== "sure" || top.score < AI_MATCH_AUTO_LINK_THRESHOLD) return null;
  const second = candidates[1];
  if (second && second.tier === "sure") return null;
  return top;
}
