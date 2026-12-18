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

function findMatchingApplication(
  applications: AppMatchCandidate[],
  preferredId: string | null,
  extractedUniversity: string | null,
): AppMatchCandidate | null {
  if (preferredId) {
    const exact = applications.find((a) => a.id === preferredId);
    if (exact) return exact;
  }
  if (extractedUniversity) {
    const needle = extractedUniversity.trim().toLowerCase();
    const byName = applications.find(
      (a) => a.universityName.toLowerCase().includes(needle) || needle.includes(a.universityName.toLowerCase()),
    );
    if (byName) return byName;
  }
  return applications[0] ?? null;
}

function sanitizeProposal(
  proposal: ProposedEmailChange,
  emailType: EmailClassificationOutput["type"],
  applications: AppMatchCandidate[],
  fallbackAppId: string | null,
): ProposedEmailChange | null {
  const matchedApp = findMatchingApplication(applications, proposal.applicationId ?? fallbackAppId, null);
  const appId = matchedApp?.id ?? null;

  if (proposal.kind !== "application_status") return { ...proposal, applicationId: appId };
  if (!appId) return null;
  if (emailType === "acceptance") return { ...proposal, applicationId: appId, targetStatus: "accepted" };
  if (emailType === "refusal") return { ...proposal, applicationId: appId, targetStatus: "refused" };
  if (emailType === "interview_invitation" && matchedApp?.status === "preparing") {
    return { ...proposal, applicationId: appId, targetStatus: "submitted" };
  }
  return null;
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
    interview_invitation: "Entretien d'admission",
    deadline: "Échéance dossier",
    refund: "Suivi de remboursement",
  };
  const base = titleMap[classification.type] ?? classification.summary.slice(0, 200);
  return `${base}${titleMap[classification.type] ? suffix : ""}`;
}

function deriveDecisionProposals(
  classification: EmailClassificationOutput,
  defaultApp: AppMatchCandidate | null,
  title: string,
  deadline: string | null,
): ProposedEmailChange[] {
  if (classification.type === "acceptance" || classification.type === "refusal") {
    const targetStatus = classification.type === "acceptance" ? "accepted" : "refused";
    if (!defaultApp || defaultApp.status === targetStatus) return [];
    return [{ ...makeEmptyProposal("application_status"), applicationId: defaultApp.id, targetStatus, dueDate: deadline }];
  }
  if (classification.type === "interview_invitation") {
    const res: ProposedEmailChange[] = [];
    if (defaultApp?.status === "preparing") {
      res.push({ ...makeEmptyProposal("application_status"), applicationId: defaultApp.id, targetStatus: "submitted", dueDate: deadline });
    }
    res.push({ ...makeEmptyProposal("task_interview"), applicationId: defaultApp?.id ?? null, title, dueDate: deadline });
    return res;
  }
  return [];
}

function deriveFallbackProposals(
  classification: EmailClassificationOutput,
  defaultApp: AppMatchCandidate | null,
  hasVisaFile: boolean,
): ProposedEmailChange[] {
  const deadline = classification.extracted.deadline ?? null;
  const title = buildDefaultTitle(classification);
  const simpleTaskKind = SIMPLE_TASK_KIND_MAP[classification.type];

  if (simpleTaskKind) {
    const withAmount = classification.type === "payment_requested" || classification.type === "refund";
    return [{
      ...makeEmptyProposal(simpleTaskKind),
      applicationId: defaultApp?.id ?? null,
      title,
      dueDate: deadline,
      amountMinor: withAmount ? classification.extracted.amountMinor : null,
      currency: withAmount ? classification.extracted.currency : null,
    }];
  }
  if (classification.type === "visa_update" && hasVisaFile) {
    return [{ ...makeEmptyProposal("visa_note"), dueDate: deadline, note: classification.summary }];
  }
  return deriveDecisionProposals(classification, defaultApp, title, deadline);
}

export function normalizeSafeProposedChanges(params: {
  classification: EmailClassificationOutput;
  applications: AppMatchCandidate[];
  defaultApplicationId: string | null;
  hasVisaFile: boolean;
}): ProposedEmailChange[] {
  const defaultApp = findMatchingApplication(
    params.applications,
    params.defaultApplicationId,
    params.classification.extracted.universityName,
  );
  const sanitized = params.classification.proposedChanges
    .map((p) => sanitizeProposal(p, params.classification.type, params.applications, defaultApp?.id ?? null))
    .filter((p): p is ProposedEmailChange => p !== null);

  return sanitized.length > 0
    ? sanitized
    : deriveFallbackProposals(params.classification, defaultApp, params.hasVisaFile);
}

export function shouldAutoApplyClassification(
  classification: EmailClassificationOutput,
  normalizedChanges: ProposedEmailChange[],
): boolean {
  if (classification.confidence < AI_AUTO_APPLY_THRESHOLD) return false;
  if (classification.hasDoubt || classification.type === "other") return false;
  return classification.type === "info" || normalizedChanges.length > 0;
}
