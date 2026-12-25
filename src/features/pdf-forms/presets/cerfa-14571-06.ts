import type { PdfFormFieldBox } from "../types";

/**
 * B2: Ready-made verified mapping for official French long-stay visa form Cerfa 14571*06.
 * Recognised strictly by file SHA-256. Positions verified against rendered 3-page PDFs.
 */
export const CERFA_14571_06_SHA256 = "1a56ba9a5c50f639d2be096b325042318aea4fb9bdd2af6f0e08a1c1b53b1cc5";

type PresetRow = [
  q: string,
  kind: "tx" | "cb",
  page: number,
  x: number,
  y: number,
  w: number,
  h: number,
  dataKey: string,
  label: string,
  opts?: "UPPER" | "date" | "wrap",
];

const ROWS: PresetRow[] = [
  ["Q1", "tx", 0, 0.053, 0.205, 0.665, 0.02, "student.last_name", "1. Nom(s)", "UPPER"],
  ["Q2", "tx", 0, 0.053, 0.241, 0.665, 0.012, "student.previous_last_names", "2. Nom(s) de famille antérieur(s)"],
  ["Q3", "tx", 0, 0.053, 0.269, 0.665, 0.012, "student.first_name", "3. Prénom(s)"],
  ["Q4", "tx", 0, 0.053, 0.318, 0.135, 0.02, "identity.birth_date", "4. Date de naissance", "date"],
  ["Q5", "tx", 0, 0.2, 0.297, 0.232, 0.018, "identity.birth_place", "5. Lieu de naissance"],
  ["Q6", "tx", 0, 0.2, 0.336, 0.232, 0.02, "identity.birth_country", "6. Pays de naissance"],
  ["Q7", "tx", 0, 0.446, 0.297, 0.272, 0.018, "identity.nationality", "7. Nationalité actuelle"],
  ["Q7b", "tx", 0, 0.446, 0.338, 0.272, 0.02, "identity.birth_nationality", "Nationalité à la naissance si différente"],
  ["Q8", "cb", 0, 0.0572, 0.3751, 0.0134, 0.0134, "identity.sex", "Masculin"],
  ["Q8", "cb", 0, 0.1337, 0.3751, 0.0134, 0.0134, "identity.sex", "Féminin"],
  ["Q9", "cb", 0, 0.2296, 0.3755, 0.0134, 0.0134, "identity.marital_status", "Célibataire"],
  ["Q9", "cb", 0, 0.3185, 0.3755, 0.0134, 0.0134, "identity.marital_status", "Marié(e)"],
  ["Q9", "cb", 0, 0.3947, 0.3755, 0.0134, 0.0134, "identity.marital_status", "Séparé(e)"],
  ["Q9", "cb", 0, 0.476, 0.3755, 0.0134, 0.0134, "identity.marital_status", "Divorcé(e)"],
  ["Q9", "cb", 0, 0.5616, 0.3755, 0.0134, 0.0134, "identity.marital_status", "Veuf(ve)"],
  ["Q9", "cb", 0, 0.2296, 0.3872, 0.0134, 0.0134, "identity.marital_status", "Autre"],
  ["Q10", "tx", 0, 0.053, 0.43, 0.665, 0.088, "stay.minor_guardian", "10. Pour les mineurs : autorité parentale", "wrap"],
  ["Q11", "tx", 0, 0.34, 0.528, 0.375, 0.013, "identity.national_id_number", "11. Numéro national d'identité"],
  ["Q12", "cb", 0, 0.2887, 0.545, 0.0134, 0.0134, "identity.travel_document_type", "Passeport diplomatique"],
  ["Q12", "cb", 0, 0.4673, 0.545, 0.0134, 0.0134, "identity.travel_document_type", "Passeport de service"],
  ["Q12", "cb", 0, 0.2887, 0.5564, 0.0134, 0.0134, "identity.travel_document_type", "Passeport officiel"],
  ["Q12", "cb", 0, 0.4673, 0.5564, 0.0134, 0.0134, "identity.travel_document_type", "Passeport spécial"],
  ["Q12", "cb", 0, 0.2887, 0.5677, 0.0134, 0.0134, "identity.travel_document_type", "Passeport ordinaire"],
  ["Q12", "cb", 0, 0.4673, 0.5677, 0.0134, 0.0134, "identity.travel_document_type", "Autre document de voyage"],
  ["Q13", "tx", 0, 0.053, 0.61, 0.205, 0.018, "student.passport_number", "13. Numéro du document de voyage"],
  ["Q14", "tx", 0, 0.267, 0.618, 0.134, 0.013, "identity.passport_issue_date", "14. Date de délivrance", "date"],
  ["Q15", "tx", 0, 0.409, 0.618, 0.134, 0.013, "student.passport_expiry", "15. Date d'expiration", "date"],
  ["Q16", "tx", 0, 0.55, 0.607, 0.17, 0.024, "identity.passport_issuing_authority", "16. Délivré par", "wrap"],
  ["Q17", "tx", 0, 0.053, 0.648, 0.665, 0.028, "student.address", "17. Adresse du domicile", "wrap"],
  ["Q18", "tx", 0, 0.053, 0.695, 0.35, 0.013, "student.email", "18. Adresse électronique"],
  ["Q19", "tx", 0, 0.415, 0.695, 0.305, 0.013, "student.phone", "19. Numéro(s) de téléphone"],
  ["Q20a", "tx", 0, 0.053, 0.744, 0.248, 0.014, "identity.residence_permit", "20. Numéro du titre de séjour"],
  ["Q20b", "tx", 0, 0.311, 0.744, 0.2, 0.014, "identity.residence_permit_issue_date", "20. Date de délivrance", "date"],
  ["Q20c", "tx", 0, 0.52, 0.744, 0.2, 0.014, "identity.residence_permit_expiry", "20. Date d'expiration", "date"],
  ["Q21", "tx", 0, 0.053, 0.775, 0.665, 0.013, "student.occupation", "21. Activité professionnelle actuelle"],
  ["Q22", "tx", 0, 0.053, 0.817, 0.665, 0.066, "student.current_school", "22. Etablissement d'enseignement actuel", "wrap"],
  ["Q23", "cb", 0, 0.11, 0.8965, 0.0134, 0.0134, "stay.purpose", "Activité professionnelle"],
  ["Q23", "cb", 0, 0.2887, 0.8965, 0.0134, 0.0134, "stay.purpose", "Etudes"],
  ["Q23", "cb", 0, 0.4078, 0.8965, 0.0134, 0.0134, "stay.purpose", "Stage/formation"],
  ["Q23", "cb", 0, 0.5269, 0.8965, 0.0134, 0.0134, "stay.purpose", "Mariage"],
  ["Q23", "cb", 0, 0.5952, 0.8965, 0.0134, 0.0134, "stay.purpose", "Raison médicale"],
  ["Q23", "cb", 0, 0.11, 0.9078, 0.0134, 0.0134, "stay.purpose", "Etablissement familial"],
  ["Q23", "cb", 0, 0.2887, 0.9078, 0.0134, 0.0134, "stay.purpose", "Etablissement privé/Visiteur"],
  ["Q23", "cb", 0, 0.5269, 0.9078, 0.0134, 0.0134, "stay.purpose", "Visa de retour"],
  ["Q23", "cb", 0, 0.11, 0.9192, 0.0134, 0.0134, "stay.purpose", "Prise de fonctions officielles"],
  ["Q23", "cb", 0, 0.2887, 0.9192, 0.0134, 0.0134, "stay.purpose", "Autre (à préciser)"],
  ["Q24a", "tx", 1, 0.053, 0.058, 0.88, 0.026, "application.host_school_name", "24. Etablissement d'accueil : Nom"],
  ["Q24b", "tx", 1, 0.053, 0.088, 0.88, 0.026, "application.host_school_address", "24. Etablissement d'accueil : Adresse", "wrap"],
  ["Q24c", "tx", 1, 0.053, 0.118, 0.88, 0.026, "application.host_school_email", "24. Etablissement d'accueil : Courriel"],
  ["Q24d", "tx", 1, 0.053, 0.148, 0.88, 0.026, "application.host_school_phone", "24. Etablissement d'accueil : Téléphone"],
  ["Q25", "tx", 1, 0.053, 0.274, 0.88, 0.04, "stay.host_address", "25. Adresse en France pendant le séjour", "wrap"],
  ["Q26", "tx", 1, 0.075, 0.333, 0.84, 0.013, "stay.arrival_date", "26. Date d'entrée prévue", "date"],
  ["Q27", "cb", 1, 0.0706, 0.3616, 0.0134, 0.0134, "stay.length_of_stay", "Entre 3 et 6 mois"],
  ["Q27", "cb", 1, 0.2266, 0.3616, 0.0134, 0.0134, "stay.length_of_stay", "Entre 6 mois et un an"],
  ["Q27", "cb", 1, 0.4206, 0.3616, 0.0134, 0.0134, "stay.length_of_stay", "Supérieure à un an"],
  ["Q29a", "tx", 1, 0.07, 0.814, 0.845, 0.024, "stay.means_of_support", "29. Moyens d'existence en France", "wrap"],
  ["Q29b", "cb", 1, 0.4817, 0.8436, 0.0134, 0.0134, "stay.scholarship_flag", "OUI"],
  ["Q29b", "cb", 1, 0.5679, 0.8436, 0.0134, 0.0134, "stay.scholarship_flag", "NON"],
  ["Q29c", "tx", 1, 0.07, 0.876, 0.845, 0.072, "stay.scholarship_details", "29. Organisme et montant de la bourse", "wrap"],
  ["Q30a", "cb", 2, 0.7129, 0.0463, 0.0134, 0.0134, "stay.financial_sponsor", "OUI"],
  ["Q30a", "cb", 2, 0.7991, 0.0463, 0.0134, 0.0134, "stay.financial_sponsor", "NON"],
  ["Q30b", "tx", 2, 0.079, 0.077, 0.85, 0.155, "stay.sponsor_details", "30. Personne(s) qui prennent en charge", "wrap"],
  ["Q31a", "cb", 2, 0.7114, 0.2481, 0.0134, 0.0134, "stay.family_in_host_country", "OUI"],
  ["Q31a", "cb", 2, 0.7976, 0.2481, 0.0134, 0.0134, "stay.family_in_host_country", "NON"],
  ["Q31b", "tx", 2, 0.079, 0.279, 0.85, 0.22, "stay.family_details", "31. Membres de la famille en France", "wrap"],
  ["Q32a", "cb", 2, 0.7106, 0.5331, 0.0143, 0.0143, "stay.previous_long_stays", "OUI"],
  ["Q32a", "cb", 2, 0.7977, 0.5331, 0.0143, 0.0143, "stay.previous_long_stays", "NON"],
  ["Q32b", "tx", 2, 0.079, 0.564, 0.85, 0.034, "stay.previous_stay_details", "32. Dates et motifs des séjours", "wrap"],
  ["Q32c", "tx", 2, 0.079, 0.622, 0.85, 0.08, "stay.previous_stay_addresses", "32. Adresses des séjours", "wrap"],
];

/** A2: Full printed question titles for checkbox groups so staff never see an option ("OUI") as title. */
const QUESTION_LABELS: Record<string, string> = {
  Q8: "Sexe",
  Q9: "État civil",
  Q12: "Type du document de voyage",
  Q23: "Motif du visa",
  Q27: "Durée prévue du séjour en France",
  Q29b: "Serez-vous titulaire d'une bourse ?",
  Q30a: "Serez-vous pris(e) en charge par une ou plusieurs personnes en France ?",
  Q31a: "Des membres de votre famille résident-ils en France ?",
  Q32a: "Avez-vous déjà résidé plus de trois mois consécutifs en France ?",
};

export const CERFA_HAND_ONLY_ITEMS: string[] = [
  "Photo d'identité",
  "Date et signature",
  "Question 28 (membres de la famille qui voyagent avec l'étudiant)",
  "Question 20 (si l'étudiant réside hors de son pays de nationalité)",
];

export const CERFA_14571_06_MAPPING: PdfFormFieldBox[] = ROWS.map(([q, kind, page, x, y, width, height, dataKey, label, opts], idx) => ({
  id: `cerfa-${idx + 1}-${q.toLowerCase()}`,
  fieldName: `cerfa_${q.toLowerCase()}_${idx + 1}`,
  label,
  fieldType: kind === "cb" ? "checkbox" : "text",
  page,
  x,
  y,
  width,
  height,
  dataKey,
  questionNumber: q,
  questionLabel: QUESTION_LABELS[q] ?? null,
  matchValue: kind === "cb" ? label : null,
  uppercase: opts === "UPPER",
  dateFormat: opts === "date" ? "DD/MM/YYYY" : null,
  multiline: opts === "wrap",
  fontSize: kind === "tx" ? 9 : undefined,
  latinOnly: true,
}));

export function getVerifiedPresetByHash(fileHash: string): { id: string; name: string; mapping: PdfFormFieldBox[] } | null {
  if (fileHash === CERFA_14571_06_SHA256) {
    return { id: "cerfa-14571-06", name: "Cerfa 14571*06 (Demande de visa long séjour)", mapping: CERFA_14571_06_MAPPING };
  }
  return null;
}
