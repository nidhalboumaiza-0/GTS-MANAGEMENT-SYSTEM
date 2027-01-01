/**
 * Fixed case-insensitive mapping from training-centre source domain labels
 * to public.study_fields.code values (Module 20A).
 * Any label absent from this map is reported as a problem, never dropped silently.
 */
export const TRAINING_DOMAIN_TO_FIELD_CODE: Readonly<Record<string, string>> = {
  "it and computer science": "computer_science",
  "information technology": "computer_science",
  "networks and cybersecurity": "computer_science",

  "web and digital design": "arts_design",

  "management and business": "business_management",
  "business and management": "business_management",
  "business and commerce": "business_management",
  "business and marketing": "business_management",
  "marketing and sales": "business_management",

  "accounting": "finance_accounting",

  "culinary arts and pastry": "culinary_arts",

  "hotel management": "tourism_hospitality",
  "tourism and hospitality": "tourism_hospitality",
  "tourism": "tourism_hospitality",
  "hospitality": "tourism_hospitality",

  "health and care": "nursing_allied_health",
  "health": "nursing_allied_health",
  "health and social services": "nursing_allied_health",
  "health and pharmacy": "nursing_allied_health",

  "health and safety": "health_sciences",

  "mechanics and automotive": "automotive_mechanics",
  "automotive": "automotive_mechanics",
  "automotive and transport": "automotive_mechanics",
  "engineering and automotive": "automotive_mechanics",

  "mechanics and mechatronics": "mechanical_industrial",
  "industrial automation and robotics": "mechanical_industrial",

  "electrical and electronics": "electrical_electronics",

  "beauty and hairdressing": "beauty_hairdressing",

  "agriculture and food industry": "agriculture_food",
  "agriculture and food": "agriculture_food",
  "food quality": "agriculture_food",

  "logistics and transport": "logistics_transport",
  "transport and logistics": "logistics_transport",

  "construction and building trades": "construction_trades",
  "construction and building": "construction_trades",
  "construction": "construction_trades",

  "aviation and airport services": "aviation_airport",

  "social and educational support": "social_sciences",

  "education and social work": "education",
  "education and childcare": "education",

  "science and laboratory": "physics_chemistry",

  "engineering": "engineering",

  "media": "communication_media",
  "media and audiovisual": "communication_media",

  "languages and translation": "languages_translation",
  "languages for work": "languages_translation",
};

export function mapTrainingDomainLabel(rawLabel: string): string | null {
  const normalized = rawLabel.trim().toLowerCase().replace(/\s+/g, " ");
  if (!normalized) return null;
  return TRAINING_DOMAIN_TO_FIELD_CODE[normalized] ?? null;
}
