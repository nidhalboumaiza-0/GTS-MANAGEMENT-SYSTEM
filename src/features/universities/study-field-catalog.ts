import {
  STUDY_FIELD_GROUPS_PART1,
  type StudyFieldSeedDef,
} from "./study-field-catalog-part1";
import { STUDY_FIELD_GROUPS_PART2 } from "./study-field-catalog-part2";
import { STUDY_FIELD_GROUPS_PART3 } from "./study-field-catalog-part3";

export type { StudyFieldSeedDef };

export const STUDY_FIELD_CATALOG: readonly StudyFieldSeedDef[] = [
  ...STUDY_FIELD_GROUPS_PART1,
  ...STUDY_FIELD_GROUPS_PART2,
  ...STUDY_FIELD_GROUPS_PART3,
];

export const ALIAS_TO_FIELD_CODE: ReadonlyMap<string, string> = new Map(
  STUDY_FIELD_CATALOG.flatMap((field) =>
    field.aliases.map((alias) => [alias, field.code] as const),
  ),
);
