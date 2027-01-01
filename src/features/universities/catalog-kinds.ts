export const TRAINING_CENTER_KIND = "training_center" as const;

export const UNIVERSITY_CATALOG_KINDS = ["university", "school", "platform"] as const;
export const APPLICATION_UNIVERSITY_KINDS = ["university", "school"] as const;
export const ALL_CATALOG_KINDS = [...UNIVERSITY_CATALOG_KINDS, TRAINING_CENTER_KIND] as const;

export const FORMATION_PRO_LEVEL_CODE = "formation_pro" as const;

export type CatalogKind = (typeof ALL_CATALOG_KINDS)[number];

export function isTrainingCenterKind(kind: string | null | undefined): boolean {
  return kind === TRAINING_CENTER_KIND;
}

export function isUniversityLevelCode(code: string | null | undefined): boolean {
  return code !== FORMATION_PRO_LEVEL_CODE;
}
