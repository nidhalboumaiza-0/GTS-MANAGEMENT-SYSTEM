// Exact deterministic mappings from raw JSON visa/scholarship dataset values
// to Rule 22 document_types codes, study_fields codes, and DB university names.
// Unmapped document names are never silently invented; they are collected and reported.

export const DOCUMENT_NAME_TO_CODE: Readonly<Record<string, string>> = {
  // Identity & civil status
  "Passport": "passport",
  "National identity card (CIN)": "id_card",
  "Identity document": "id_card",
  "Birth certificate": "birth_certificate",
  "Birth certificate extract and family status certificate": "birth_certificate",
  "Biometric passport photos": "id_photo",
  "Passport photo": "id_photo",
  "Passport photograph": "id_photo",
  "Passport photos": "id_photo",
  "Passport photos (2, ICAO)": "id_photo",

  // Diplomas & transcripts
  "Baccalaureate diploma and transcripts": "baccalaureate",
  "Secondary school diploma (baccalaureate)": "baccalaureate",
  "School leaving certificates": "baccalaureate",
  "Bachelor diploma": "licence_diploma",
  "Bachelor degree and transcripts": "licence_diploma",
  "Master degree and transcripts": "master_diploma",
  "Master diploma and transcripts": "master_diploma",
  "Master's degree and track applied for": "master_diploma",
  "Transcript of records": "academic_transcript",
  "University transcripts": "academic_transcript",
  "Degree certificates and transcripts": "academic_transcript",
  "Diplomas and transcripts": "academic_transcript",
  "Previous diplomas and transcripts": "academic_transcript",
  "University degree and transcripts": "academic_transcript",
  "Official academic certificate": "academic_transcript",
  "Proof of previous or current academic studies": "academic_transcript",
  "Detail of courses taken in 2026-2027": "academic_transcript",
  "Description of the final semester/year of the bachelor's programme (if degree not yet obtained)":
    "academic_transcript",
  "Certificate of passing the graduation exam": "academic_transcript",

  // CV, motivation, recommendation, language
  "CV": "cv",
  "Curriculum vitae (CV)": "cv",
  "Motivation letter": "motivation_letter",
  "Cover letter": "motivation_letter",
  "Letter of intent": "motivation_letter",
  "Master application letter mentioning the Wings scholarship": "motivation_letter",
  "Letter of recommendation": "recommendation_letter",
  "Recommendation letter": "recommendation_letter",
  "Recommendation letters": "recommendation_letter",
  "Letter of support from Swiss academic supervisor": "recommendation_letter",
  "Letter of support from supervising professor": "recommendation_letter",
  "Nomination letter": "recommendation_letter",
  "Language certificate": "language_certificate",
  "French language certificate": "language_certificate",
  "Romanian language certificate": "language_certificate",
  "Language skills statement": "language_certificate",
  "Proof of language proficiency": "language_certificate",
  "Proof of previous German language skills": "language_certificate",

  // Acceptance, enrolment & platform attestations
  "Certificate of enrolment": "acceptance_letter",
  "Doctoral admission / supervisor confirmation": "acceptance_letter",
  "Doctoral school admission letter": "acceptance_letter",
  "Letter of Acceptance for studies": "acceptance_letter",
  "Letter of admission": "acceptance_letter",
  "Letter of invitation": "acceptance_letter",
  "Master's registration confirmation": "acceptance_letter",
  "Proof of acceptance and enrolment fee payment": "acceptance_letter",
  "Proof of admission to a higher education institution": "acceptance_letter",
  "Proof of admission to the course": "acceptance_letter",
  "Proof of admission to the master's programme": "acceptance_letter",
  "Proof of enrolment": "acceptance_letter",
  "Proof of enrolment / acceptance": "acceptance_letter",
  "Proof of enrolment in an intensive language course": "acceptance_letter",
  "Proof of enrolment in language course": "acceptance_letter",
  "Proof of enrolment or pre-enrolment": "acceptance_letter",
  "University admission letter": "acceptance_letter",
  "Host institution acceptance certificate (attestation d'accueil)": "acceptance_letter",
  "Campus France Études en France attestation": "platform_certificate",
  "Universitaly pre-enrolment summary (validated)": "platform_certificate",

  // Sensitive financial documents (is_sensitive = true)
  "Family income documents (for ISEE)": "income_declaration",
  "Socio-economic situation declaration": "income_declaration",
  "Proof of economic situation (only for the hardship top-up)": "income_declaration",
  "Proof of financial means": "bank_statement",
  "Proof of financial resources": "bank_statement",
  "Proof of means of support": "bank_statement",
  "Proof of financial means (blocked account)": "blocked_account",
  "Proof of financial means and bank blocking certificate": "blocked_account",
  "Doctoral contract or funding proof": "scholarship_letter",
  "Thesis funding plan": "scholarship_letter",
  "Proof of previous financial aid or scholarships": "scholarship_letter",

  // Accommodation, health insurance, criminal record, medical certificate
  "Proof of accommodation": "proof_of_accommodation",
  "Health insurance": "health_insurance",
  "Medical insurance": "health_insurance",
  "Travel insurance": "health_insurance",
  "Criminal record certificate": "criminal_record",
  "SEF/AIMA criminal record enquiry request": "criminal_record",
  "Medical certificate": "medical_certificate",

  // Visa & scholarship review additions (Module 8D review fix)
  "Visa application form (VIDEX)": "visa_application_form",
  "Visa application form (eVisa)": "visa_application_form",
  "Visa application form (long-stay, Type D)": "visa_application_form",
  "Long-stay visa application form (France-Visas)": "visa_application_form",
  "National visa (D) application form": "visa_application_form",
  "National visa application form": "visa_application_form",
  "Proof of payment of authorisation fee (Form 790, code 038)": "visa_fee_receipt",
  "Proof of payment of the CHF 200 administrative fee": "visa_fee_receipt",
  "Round-trip travel reservation": "travel_reservation",
  "Parental consent": "parental_consent",
  "Parental consent (notarised declaration)": "parental_consent",
  "Research proposal": "research_proposal",
  "Master thesis pre-proposal": "research_proposal",
  "Proof of tuition fee payment": "tuition_fee_receipt",
};

export function resolveDocumentTypeCode(
  docName: string,
  scholarshipLevels?: ReadonlyArray<string>,
): string | null {
  if (docName === "Diploma") {
    if (!scholarshipLevels || scholarshipLevels.length !== 1) return null;
    if (scholarshipLevels[0] === "licence") return "licence_diploma";
    if (scholarshipLevels[0] === "master") return "master_diploma";
    return null;
  }
  return DOCUMENT_NAME_TO_CODE[docName] ?? null;
}

export const SCHOLARSHIP_UNIVERSITY_ALIASES: Readonly<Record<string, string>> = {
  "ETH Zurich": "ETH Zurich - Swiss Federal Institute of Technology Zurich",
  "National University of Science and Technology POLITEHNICA Bucharest":
    "Politehnica University of Bucharest (Universitatea Națională de Știință și Tehnologie Politehnica București)",
  "Politehnica University of Timișoara":
    "Politehnica University of Timișoara (Universitatea Politehnica Timișoara)",
  "Pompeu Fabra University — UPF Barcelona School of Management (UPF-BSM)":
    "Pompeu Fabra University (Universitat Pompeu Fabra)",
  "Sorbonne Université": "Sorbonne University (Sorbonne Université)",
  "Transilvania University of Brasov":
    "Transilvania University of Brașov (Universitatea Transilvania din Brașov)",
  "University of Bucharest": "University of Bucharest (Universitatea din București)",
  "Università della Svizzera italiana": "Università della Svizzera italiana (USI)",
  "Université Claude Bernard Lyon 1 (Université de Lyon)":
    "Claude Bernard University Lyon 1 (Université Claude Bernard Lyon 1)",
  "Université Côte d'Azur": "Côte d'Azur University (Université Côte d'Azur)",
  "Université Grenoble Alpes": "Grenoble Alpes University (Université Grenoble Alpes)",
  "Université Paris-Saclay (Paris-Saclay University)":
    "Paris-Saclay University (Université Paris-Saclay)",
  "Université de Strasbourg": "University of Strasbourg (Université de Strasbourg)",
  "West University of Timișoara":
    "West University of Timișoara (Universitatea de Vest din Timișoara)",
};

const FIELD_PATTERNS: ReadonlyArray<{ code: string; regex: RegExp }> = [
  { code: "computer_science", regex: /\b(computer science|informatics|software|digital sciences?|cybersecurity)\b/i },
  { code: "ai_data_science", regex: /\b(data|intelligence|ai|artificial intelligence)\b/i },
  { code: "engineering", regex: /\b(engineering|ing[ée]nieur)\b/i },
  { code: "electrical_electronics", regex: /\b(electrical|electronics?|microelectronics)\b/i },
  { code: "mechanical_industrial", regex: /\b(mechanical|mechanics|industrial|manufacturing)\b/i },
  { code: "civil_urban_engineering", regex: /\b(civil|urban)\b/i },
  { code: "architecture", regex: /\barchitect/i },
  { code: "mathematics", regex: /\bmath/i },
  { code: "physics_chemistry", regex: /\b(physics|chemistry|chemical|quantum|nanomaterials?|materials? science)\b/i },
  { code: "natural_sciences", regex: /\b(earth|planetary|astro|geo|science)\b/i },
  { code: "biology_biotech", regex: /\b(biolog|biomed|biotech)\b/i },
  { code: "environmental_sciences", regex: /\b(environm|ecolog|climat|sustainab|water|hydro)\b/i },
  { code: "energy", regex: /\b(energy|renewable)\b/i },
  { code: "agriculture_food", regex: /\b(agricult|forest|food)\b/i },
  { code: "medicine", regex: /\b(medicine|medical)\b/i },
  { code: "health_sciences", regex: /\b(health|public health)\b/i },
  { code: "economics", regex: /\b(econom|development economics)\b/i },
  { code: "finance_accounting", regex: /\b(financ|account)\b/i },
  { code: "business_management", regex: /\b(business|management|admin)\b/i },
  { code: "law_public_admin", regex: /\b(law|ll\.m|legal|governance|public policy)\b/i },
  { code: "political_international", regex: /\b(political|international|diplom|peace)\b/i },
  { code: "social_sciences", regex: /\b(social|sociology|anthropology)\b/i },
  { code: "humanities_history", regex: /\b(humanit|history|philosoph|theology|relig|letters|civilization)\b/i },
  { code: "languages_translation", regex: /\b(language|linguist|french language|german language|portuguese)\b/i },
  { code: "communication_media", regex: /\b(communication|media|journalism|culture)\b/i },
  { code: "arts_design", regex: /\b(arts?|design)\b/i },
];

export function extractScholarshipFieldMatch(
  rawFields: string | null | undefined,
  fieldIdByCode: ReadonlyMap<string, string>,
): { isAllFields: boolean; studyFieldIds: string[] } {
  const text = (rawFields ?? "").trim();
  if (!text || /^all(?:\b|\s*\()/i.test(text) || /\(all subjects\)/i.test(text)) {
    return { isAllFields: true, studyFieldIds: [] };
  }
  const ids = new Set<string>();
  for (const entry of FIELD_PATTERNS) {
    if (entry.regex.test(text)) {
      const id = fieldIdByCode.get(entry.code);
      if (id) ids.add(id);
    }
  }
  return { isAllFields: false, studyFieldIds: Array.from(ids).sort() };
}

export function normalizeScholarshipLevel(level: string): string {
  const lower = level.trim().toLowerCase();
  if (lower === "doctorate") return "doctorat";
  return lower;
}

export function isMesrsScholarship(name: string, provider: string | null | undefined): boolean {
  return name.toUpperCase().includes("MESRS") || (provider ?? "").toLowerCase() === "mesrs";
}
