/**
 * C6: Fixed meaning code lists for PDF checkbox/radio matching.
 * The AI picks a canonical code from these lists instead of matching free text.
 */

export const CHOICE_CODE_SYNONYMS: Record<string, Record<string, string[]>> = {
  sex: {
    M: ["m", "male", "masculin", "homme", "mr", "monsieur", "ذكر"],
    F: ["f", "female", "feminin", "femme", "mme", "madame", "mlle", "انثى", "أنثى"],
    X: ["x", "other", "autre", "non-binaire", "non binaire"],
  },
  marital_status: {
    single: ["single", "celibataire", "unmarried", "أعزب", "عزباء"],
    married: ["married", "marie", "mariee", "متزوج", "متزوجة"],
    divorced: ["divorced", "divorce", "divorcee", "مطلق", "مطلقة"],
    widowed: ["widowed", "veuf", "veuve", "أرمل", "أرملة"],
    other: ["other", "autre", "pacs", "separe", "separee"],
  },
  passport_type: {
    ordinary: ["ordinary", "ordinaire", "passeport ordinaire", "عادي"],
    diplomatic: ["diplomatic", "diplomatique", "دبلوماسي"],
    service: ["service", "de service", "passeport de service"],
    official: ["official", "officiel", "passeport officiel"],
    travel_document: ["travel document", "titre de voyage", "laissez-passer"],
  },
  purpose: {
    studies: ["studies", "study", "etude", "etudes", "etudes superieures", "student", "etudiant", "دراسة", "طالب"],
    work: ["work", "activite professionnelle", "emploi", "salaried", "travail", "عمل"],
    family: ["family", "etablissement familial", "famille", "regroupement familial", "عائلي"],
    medical: ["medical", "sante", "soins", "طبية"],
    tourism: ["tourism", "tourisme", "visite", "سياحة"],
    other: ["other", "autre", "etablissement prive", "stage"],
  },
  duration: {
    under_3_months: ["under_3_months", "moins de 3 mois", "< 3 mois", "court sejour"],
    "3_to_6_months": ["3_to_6_months", "3 a 6 mois", "entre 3 et 6 mois", "4 mois", "5 mois", "6 mois"],
    "6_to_12_months": ["6_to_12_months", "6 a 12 mois", "entre 6 mois et 1 an", "7 mois", "8 mois", "9 mois", "10 mois", "11 mois", "12 mois", "1 an", "un an"],
    over_12_months: ["over_12_months", "plus d'un an", "superieur a 1 an", "> 12 mois", "2 ans", "3 ans"],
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

function normCodeText(val: string): string {
  return val
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/['’]/g, "'")
    .trim()
    .toLowerCase();
}

export function resolveCanonicalChoiceCode(raw: string, category?: string): string | null {
  const n = normCodeText(raw);
  if (!n) return null;
  const groups = category && CHOICE_CODE_SYNONYMS[category]
    ? [CHOICE_CODE_SYNONYMS[category]]
    : Object.values(CHOICE_CODE_SYNONYMS);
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
  for (const map of Object.values(CHOICE_CODE_SYNONYMS)) {
    const codeA = Object.entries(map).find(([c, syns]) => normCodeText(c) === a || syns.some((s) => normCodeText(s) === a))?.[0];
    const codeB = Object.entries(map).find(([c, syns]) => normCodeText(c) === b || syns.some((s) => normCodeText(s) === b))?.[0];
    if (codeA && codeB && codeA === codeB) return true;
  }
  return false;
}
