export type DocumentCategory =
  | "personal"
  | "baccalaureate"
  | "licence"
  | "engineering"
  | "master"
  | "academic"
  | "visa"
  | "other";

export const DOCUMENT_CATEGORY_ORDER: readonly DocumentCategory[] = [
  "personal",
  "baccalaureate",
  "licence",
  "engineering",
  "master",
  "academic",
  "visa",
  "other",
];

const CATEGORY_BY_CODE: Readonly<Record<string, DocumentCategory>> = {
  // Personal identity & civil status
  id_card: "personal",
  passport: "personal",
  birth_certificate: "personal",
  id_photo: "personal",
  parental_consent: "personal",
  criminal_record: "personal",
  medical_certificate: "personal",
  consular_residence_proof: "personal",
  sworn_declaration: "personal",

  // Baccalauréat
  baccalaureate: "baccalaureate",
  baccalaureate_transcript: "baccalaureate",

  // Licence
  licence_diploma: "licence",
  licence_transcript: "licence",

  // Engineering
  engineering_diploma: "engineering",
  engineering_transcript: "engineering",

  // Master
  master_diploma: "master",
  master_transcript: "master",

  // Academic & applications
  academic_transcript: "academic",
  cv: "academic",
  motivation_letter: "academic",
  recommendation_letter: "academic",
  language_certificate: "academic",
  study_plan: "academic",
  research_proposal: "academic",
  doctoral_supervisor_confirmation: "academic",
  acceptance_letter: "academic",
  platform_certificate: "academic",
  invitation_letter: "academic",
  hosting_agreement: "academic",

  // Visa & stay
  visa_application_form: "visa",
  visa_fee_receipt: "visa",
  tuition_fee_receipt: "visa",
  proof_of_accommodation: "visa",
  health_insurance: "visa",
  travel_reservation: "visa",
  departure_declaration: "visa",
  aima_criminal_record_request: "visa",
  nie_certificate: "visa",
  research_authorisation: "visa",
};

export function categorizeDocumentCode(code: string): DocumentCategory {
  return CATEGORY_BY_CODE[code] ?? "other";
}
