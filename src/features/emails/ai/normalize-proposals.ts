import {
  AI_AUTO_APPLY_THRESHOLD,
  type EmailClassificationOutput,
  type ProposedEmailChange,
} from "./schemas";

export interface AppMatchCandidate {
  id: string;
  universityName: string;
  status: string;
}

const SIMPLE_TASK_KIND_MAP: Record<string, ProposedEmailChange["kind"]> = {
  documents_requested: "task_documents",
  payment_requested: "task_payment",
  deadline: "task_deadline",
  refund: "task_refund",
};

function makeEmptyProposal(kind: ProposedEmailChange["kind"]): ProposedEmailChange {
  return {
    kind,
    applicationId: null,
    targetStatus: null,
    title: null,
    dueDate: null,
    documentCodes: [],
    amountMinor: null,
    currency: null,
    note: null,
  };
}

/**
 * Resolves a target application ONLY when unambiguous:
 * 1) email.application_id is explicitly matched
 * 2) extracted university name matches exactly 1 student application
 * 3) student has only 1 application
 * Never guesses applications[0] when multiple candidates exist.
 */
export function resolveCertainApplication(
  applications: AppMatchCandidate[],
  defaultApplicationId: string | null,
  extractedUniversity: string | null,
): AppMatchCandidate | null {
  if (defaultApplicationId) {
    const exact = applications.find((a) => a.id === defaultApplicationId);
    if (exact) return exact;
  }
  const needle = extractedUniversity?.trim().toLowerCase() ?? "";
  if (needle) {
    const nameMatches = applications.filter((a) => {
      const uni = a.universityName.toLowerCase();
      return uni.includes(needle) || needle.includes(uni);
    });
    if (nameMatches.length === 1) return nameMatches[0];
    if (nameMatches.length > 1) return null;
  }
  return applications.length === 1 ? applications[0] : null;
}

function resolveStatusTargetForEmail(
  emailType: EmailClassificationOutput["type"],
  certainApp: AppMatchCandidate | null,
): ProposedEmailChange["targetStatus"] | null {
  if (emailType === "acceptance") return "accepted";
  if (emailType === "refusal") return "refused";
  if (emailType === "interview_invitation" && certainApp?.status === "preparing") return "submitted";
  return null;
}

function sanitizeProposal(
  proposal: ProposedEmailChange,
  emailType: EmailClassificationOutput["type"],
  certainApp: AppMatchCandidate | null,
  hasApplications: boolean,
): ProposedEmailChange | null {
  // Ignore any AI-supplied applicationId unless it matches the unambiguous target application
  const verifiedAppId = certainApp?.id ?? null;
  if (proposal.kind !== "application_status") return { ...proposal, applicationId: verifiedAppId };
  if (!hasApplications) return null;
  const targetStatus = resolveStatusTargetForEmail(emailType, certainApp);
  return targetStatus ? { ...proposal, applicationId: verifiedAppId, targetStatus } : null;
}

function formatPaymentSuffix(amt: number | null, cur: string | null): string {
  if (amt === null || !cur) return "Paiement demandé";
  const div = cur === "TND" ? 1000 : 100;
  return `Paiement demandé : ${(amt / div).toFixed(cur === "TND" ? 3 : 2)} ${cur}`;
}

function buildDefaultTitle(classification: EmailClassificationOutput): string {
  const uni = classification.extracted.universityName;
  const suffix = uni ? ` (${uni})` : "";
  const docs = classification.extracted.documentsList.slice(0, 3).join(", ");
  const titleMap: Record<string, string> = {
    documents_requested: docs ? `Documents demandés : ${docs}` : "Documents demandés",
    payment_requested: formatPaymentSuffix(classification.extracted.amountMinor, classification.extracted.currency),
    interview_invitation: "Entretien d'admission / formation",
    deadline: "Échéance dossier",
    refund: "Suivi de remboursement",
  };
  const base = titleMap[classification.type] ?? classification.summary.slice(0, 200);
  return `${base}${titleMap[classification.type] ? suffix : ""}`;
}

function deriveDecisionProposals(
  classification: EmailClassificationOutput,
  certainApp: AppMatchCandidate | null,
  hasApplications: boolean,
  title: string,
  deadline: string | null,
): ProposedEmailChange[] {
  const verifiedAppId = certainApp?.id ?? null;
  if (classification.type === "interview_invitation") {
    const res: ProposedEmailChange[] = [];
    if (certainApp?.status === "preparing") {
      res.push({ ...makeEmptyProposal("application_status"), applicationId: certainApp.id, targetStatus: "submitted", dueDate: deadline });
    }
    res.push({ ...makeEmptyProposal("task_interview"), applicationId: verifiedAppId, title, dueDate: deadline });
    return res;
  }
  if (!hasApplications) return [];
  const targetStatus = resolveStatusTargetForEmail(classification.type, certainApp);
  if (!targetStatus || certainApp?.status === targetStatus) return [];
  return [{ ...makeEmptyProposal("application_status"), applicationId: verifiedAppId, targetStatus, dueDate: deadline }];
}

function deriveFallbackProposals(
  classification: EmailClassificationOutput,
  certainApp: AppMatchCandidate | null,
  hasApplications: boolean,
  hasVisaFile: boolean,
): ProposedEmailChange[] {
  const deadline = classification.extracted.deadline ?? null;
  const title = buildDefaultTitle(classification);
  const simpleTaskKind = SIMPLE_TASK_KIND_MAP[classification.type];

  if (simpleTaskKind) {
    const withAmount = classification.type === "payment_requested" || classification.type === "refund";
    return [{
      ...makeEmptyProposal(simpleTaskKind),
      applicationId: certainApp?.id ?? null,
      title,
      dueDate: deadline,
      amountMinor: withAmount ? classification.extracted.amountMinor : null,
      currency: withAmount ? classification.extracted.currency : null,
    }];
  }
  if (classification.type === "visa_update" && hasVisaFile) {
    return [{ ...makeEmptyProposal("visa_note"), dueDate: deadline, note: classification.summary }];
  }
  return deriveDecisionProposals(classification, certainApp, hasApplications, title, deadline);
}

export function normalizeSafeProposedChanges(params: {
  classification: EmailClassificationOutput;
  applications: AppMatchCandidate[];
  defaultApplicationId: string | null;
  hasVisaFile: boolean;
}): ProposedEmailChange[] {
  const certainApp = resolveCertainApplication(
    params.applications,
    params.defaultApplicationId,
    params.classification.extracted.universityName,
  );
  const hasApps = params.applications.length > 0;
  const sanitized = params.classification.proposedChanges
    .map((p) => sanitizeProposal(p, params.classification.type, certainApp, hasApps))
    .filter((p): p is ProposedEmailChange => p !== null);

  return sanitized.length > 0
    ? sanitized
    : deriveFallbackProposals(params.classification, certainApp, hasApps, params.hasVisaFile);
}

export function shouldAutoApplyClassification(
  classification: EmailClassificationOutput,
  normalizedChanges: ProposedEmailChange[],
): boolean {
  if (classification.confidence < AI_AUTO_APPLY_THRESHOLD) return false;
  if (classification.hasDoubt || classification.type === "other") return false;
  if (normalizedChanges.some((c) => c.kind === "application_status" && !c.applicationId)) {
    return false;
  }
  return classification.type === "info" || normalizedChanges.length > 0;
}
