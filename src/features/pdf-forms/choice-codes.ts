/**
 * B5: Fixed meaning code lists for PDF checkbox/radio matching.
 * Supports exact printed Cerfa labels (Marié(e), Séparé(e), Divorcé(e), Veuf(ve),
 * Etablissement privé/Visiteur, Entre 6 mois et un an, Supérieure à un an) and
 * parses stay durations as numbers of months (never loose fixed phrases).
 */

export const CHOICE_CODE_SYNONYMS: Record<string, Record<string, string[]>> = {
  sex: {
    M: ["m", "male", "masculin", "homme", "mr", "monsieur", "ذكر"],
    F: ["f", "female", "feminin", "femme", "mme", "madame", "mlle", "انثى", "أنثى"],
    X: ["x", "non-binaire", "non binaire"],
  },
  marital_status: {
    single: ["single", "celibataire", "unmarried", "أعزب", "عزباء"],
    married: ["married", "marie", "mariee", "marie(e)", "متزوج", "متزوجة"],
    separated: ["separated", "separe", "separee", "separe(e)", "منفصل", "منفصلة"],
    divorced: ["divorced", "divorce", "divorcee", "divorce(e)", "مطلق", "مطلقة"],
    widowed: ["widowed", "veuf", "veuve", "veuf(ve)", "أرمل", "أرملة"],
    other: ["other", "autre", "pacs"],
  },
  passport_type: {
    ordinary: ["ordinary", "ordinaire", "passeport ordinaire", "عادي"],
    diplomatic: ["diplomatic", "diplomatique", "passeport diplomatique", "دبلوماسي"],
    service: ["service", "de service", "passeport de service"],
    official: ["official", "officiel", "passeport officiel"],
    special: ["special", "passeport special"],
    travel_document: ["travel document", "titre de voyage", "autre document de voyage", "laissez-passer"],
  },
  purpose: {
    studies: ["studies", "study", "etude", "etudes", "etudes superieures", "student", "etudiant", "دراسة", "طالب"],
    internship: ["internship", "stage", "formation", "stage/formation"],
    work: ["work", "activite professionnelle", "emploi", "salaried", "travail", "عمل"],
    marriage: ["marriage", "mariage"],
    medical: ["medical", "raison medicale", "sante", "soins", "طبية"],
    family: ["family", "etablissement familial", "famille", "regroupement familial", "عائلي"],
    private_visitor: ["private_visitor", "etablissement prive/visiteur", "etablissement prive", "visiteur"],
    return_visa: ["return_visa", "visa de retour"],
    official_duty: ["official_duty", "prise de fonctions officielles"],
    other: ["other", "autre", "autre (a preciser)"],
  },
  yes_no: {
    yes: ["yes", "oui", "true", "1", "نعم"],
    no: ["no", "non", "false", "0", "لا"],
  },
  nationality: {
    TN: ["tn", "tun", "tunisie", "tunisien", "tunisienne", "tunisia", "tunisian", "تونس", "تونسي", "تونسية"],
    FR: ["fr", "fra", "france", "francais", "francaise", "french", "فرنسا"],
    MA: ["ma", "mar", "maroc", "marocain", "marocaine", "morocco", "moroccan"],
    DZ: ["dz", "dza", "algerie", "algerien", "algerienne", "algeria", "algerian"],
  },
};

export const AI_CHOICE_CODES_SUMMARY = Object.entries(CHOICE_CODE_SYNONYMS)
  .map(([group, map]) => `${group}: ${Object.keys(map).join("|")}`)
  .concat("duration_months: numeric months (e.g. '10 mois', '12 mois', '1 an', '2 ans', '18 months')")
  .join("; ");

function normCodeText(val: string): string {
  return val
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/['’]/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/**
 * B5: Parses a stay duration expression into a single month count (e.g. "12 mois" -> 12, "2 ans" -> 24).
 */
export function parseDurationMonths(raw: string): number | null {
  const n = normCodeText(raw);
  if (/^(un|1)\s*an(nee)?$/.test(n) || /^one\s+year$/.test(n)) return 12;
  const yr = /^(\d+(?:[.,]\d+)?)\s*(?:ans?|years?|yrs?)$/.exec(n);
  if (yr) return Number.parseFloat(yr[1].replace(",", ".")) * 12;
  const mo = /^(\d+(?:[.,]\d+)?)\s*(?:mois|months?|mos?)$/.exec(n);
  if (mo) return Number.parseFloat(mo[1].replace(",", "."));
  return null;
}

function durationMatchesLabel(months: number, targetLabel: string): boolean {
  const t = normCodeText(targetLabel);
  if (/moins de 3|under 3|<\s*3/.test(t)) return months > 0 && months < 3;
  if (/entre 3 et 6|3\s*(?:a|-|to)\s*6/.test(t)) return months >= 3 && months < 6;
  if (/entre 6 mois et (?:un|1) an|6\s*(?:a|-|to)\s*12/.test(t)) return months >= 6 && months <= 12;
  if (/superieur[e]? a (?:un|1) an|plus d'(?:un|1) an|over (?:1 year|12)|>\s*12/.test(t)) return months > 12;
  return false;
}

function resolveDurationCode(n: string): string | null {
  const m = parseDurationMonths(n);
  if (m === null) return null;
  if (m < 3) return "under_3_months";
  if (m < 6) return "3_to_6_months";
  return m <= 12 ? "6_to_12_months" : "over_12_months";
}

export function resolveCanonicalChoiceCode(raw: string, category?: string): string | null {
  const n = normCodeText(raw);
  if (!n) return null;
  if (category === "duration") return resolveDurationCode(n);
  const groups = category && CHOICE_CODE_SYNONYMS[category] ? [CHOICE_CODE_SYNONYMS[category]] : Object.values(CHOICE_CODE_SYNONYMS);
  for (const map of groups) {
    for (const [code, syns] of Object.entries(map)) {
      if (normCodeText(code) === n || syns.some((s) => normCodeText(s) === n)) return code;
    }
  }
  return null;
}

export function doesSemanticChoiceMatch(rawValue: string, targetMatchValue: string): boolean {
  const a = normCodeText(rawValue);
  const b = normCodeText(targetMatchValue);
  if (!a || !b) return false;
  if (a === b) return true;
  const months = parseDurationMonths(rawValue);
  if (months !== null) return durationMatchesLabel(months, targetMatchValue);
  for (const map of Object.values(CHOICE_CODE_SYNONYMS)) {
    const codeA = Object.entries(map).find(([c, syns]) => normCodeText(c) === a || syns.some((s) => normCodeText(s) === a))?.[0];
    const codeB = Object.entries(map).find(([c, syns]) => normCodeText(c) === b || syns.some((s) => normCodeText(s) === b))?.[0];
    if (codeA && codeB && codeA === codeB) return true;
  }
  return false;
}
