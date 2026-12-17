# Config Feature

Manages agency reference configuration (`countries`, `levels`, `document_types`, `requirements` matrix + copy wizard, and `app_settings`).

## Public exports (`index.ts`)
- Views: `ConfigSectionNav`, `CountriesConfigView`, `CatalogConfigView`, `RequirementsMatrixView`, `SettingsConfigView`
- Actions: country, level, document type, matrix save, transactional copy requirements, and settings Server Actions
- Helpers/types: `getConfigLocalizedName`, `computeCopyPreview`, `getIsoCountryCatalog`, config data types

## Server queries (`queries.ts`)
Imported directly by Server Components in `src/app/[locale]/(app)/config/`:
- `getCountriesConfig`, `getLevelsConfig`, `getDocumentTypesConfig`, `getRequirementsMatrixData`, `getAgencySettings`

## Tables & RPCs
- `countries`, `levels`, `document_types`, `requirements`, `app_settings`
- `save_country_level_requirements`, `copy_requirements`
