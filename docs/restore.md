# Procédure de restauration (`docs/restore.md`)

Ce guide décrit étape par étape comment restaurer la base de données PostgreSQL **et** les fichiers Storage (**passeports, diplômes, formulaires PDF, photos**) sur un projet Supabase vierge ou de test.

> [!IMPORTANT]
> Les sauvegardes quotidiennes automatiques de **Supabase Pro** (conservées 7 jours) incluent **uniquement PostgreSQL** (schéma, données, métadonnées). **Elles n'incluent PAS les fichiers Storage** (source : https://supabase.com/docs/guides/platform/backups). Une copie chiffrée séparée des buckets `student-files` et `pdf-templates` est indispensable (voir la proposition dans `docs/reports/module-19-prep.md`, section B8).

## Prérequis
- Accès administrateur au dashboard Supabase et à l'espace de sauvegarde chiffrée des fichiers.
- La clé de déchiffrement de la sauvegarde Storage (stockée dans un gestionnaire de mots de passe sécurisé, séparée du serveur).
- La variable `CREDENTIALS_ENCRYPTION_KEY` de production (indispensable pour relire les mots de passe d'e-mails de candidature dans `student_credentials`).
- `psql` ou Supabase CLI (`npx supabase`), ainsi que `age` / `gpg` / `rclone` selon l'outil de sauvegarde retenu.

## Étape 1 — Préparer le projet cible (ne jamais écraser la production sans validation)
1. Créer un projet Supabase de test dans la région **EU (`eu-west-1` Dublin)**.
2. Récupérer la chaîne de connexion directe PostgreSQL (`DB_URL_TARGET`) et la clé secrète (`SUPABASE_SECRET_KEY`).
3. Vérifier que les buckets privés existent : `student-files` et `pdf-templates` (tous deux **`public = false`**).

## Étape 2 — Restaurer la base PostgreSQL
- **Option A — Depuis le dashboard Supabase (projet principal)** : *Database → Backups → Scheduled backups → Restore to a new project* (recommandé pour un test de restauration sans risque).
- **Option B — Depuis un dump chiffré `pg_dump`** :
  ```bash
  # Déchiffrer le dump (exemple avec age)
  age -d -i backup-key.txt db-YYYY-MM-DD.dump.age > db.dump
  # Restaurer sur la base cible (vide)
  pg_restore --clean --if-exists --no-owner --no-privileges -d "$DB_URL_TARGET" db.dump
  # Supprimer immédiatement le fichier déchiffré temporaire
  rm -f db.dump
  ```
- **Option C — Base neuve sans données** : appliquer uniquement `supabase/migrations/` dans l'ordre (`npx supabase db push --remote`, en vérifiant la ligne **`Target:`** avant de confirmer — sans `--remote`, la CLI cible une base locale), puis importer les catalogues (`scripts/import-universities.ts`, `scripts/import-visa-scholarships.ts`).

## Étape 3 — Restaurer les fichiers Storage (chiffrés)
1. Télécharger et déchiffrer l'archive la plus récente correspondant au jour du dump PostgreSQL.
   ```bash
   # Exemple avec age + archive tar des deux buckets
   age -d -i backup-key.txt storage-YYYY-MM-DD.tar.gz.age | tar -xzf - -C ./restore-tmp
   ```
2. Ré-uploader les objets **à l'identique** (en conservant exactement les mêmes chemins `{student_id}/{student_document_id}/{uuid}.{ext}`, `{student_id}/photo/{uuid}.webp`, `{student_id}/forms/{uuid}.pdf`, et `pdf-templates/{uuid}.pdf`) dans les buckets privés `student-files` et `pdf-templates` via la clé `service_role` (ou `rclone copy` sur l'endpoint S3 de Supabase Storage).
3. Supprimer immédiatement le dossier temporaire `./restore-tmp`.

## Étape 4 — Vérifier la cohérence (obligatoire avant toute bascule)
1. Vérifier que les comptes utilisateurs existent et que les rôles (`admin` / `employee`) sont corrects.
2. Vérifier que **RLS est actif** sur toutes les tables et que les deux buckets sont **privés** (`public = false`).
3. Vérifier dans l'application :
   - Se connecter en admin ; ouvrir **Tableau de bord** et **Étudiants**.
   - Ouvrir 3 dossiers étudiants au hasard : télécharger un passeport/diplôme, vérifier la photo, ouvrir un formulaire PDF sauvegardé, afficher un mot de passe d'e-mail de candidature (prouve que `CREDENTIALS_ENCRYPTION_KEY` correspond bien à la base).
   - Ouvrir **`/config/health`** et contrôler le nombre de fichiers et la taille totale enregistrée.
4. Comparer les totaux entre la base restaurée (`document_files`, `pdf_form_templates`) et les objets réellement présents dans Storage (0 fichier manquant attendu).

## Étape 5 — Bascule (uniquement en cas d'incident réel)
1. Mettre à jour les variables d'environnement Vercel (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`).
2. Redéployer sur Vercel et vérifier `/config/health`, la connexion, un téléchargement PDF et un export CSV.
3. Informer l'équipe si des fichiers uploadés **entre** la dernière sauvegarde et l'incident doivent être re-déposés manuellement.

## Proposition de sauvegarde chiffrée des buckets Storage (en attente d'accord)
> [!NOTE]
> Rien n'a été créé ni acheté. Voici deux options simples compatibles **résidence UE** pour une copie nocturne chiffrée (`rclone crypt` ou `age`) des buckets `student-files` et `pdf-templates` :
> 1. **Backblaze B2 — région EU Central (Amsterdam)** : **$0.00695 / Go / mois** (10 premiers Go gratuits, egress gratuit jusqu'à 3× le volume stocké, API d'upload/download gratuites). Pour ~5–20 Go de dossiers étudiants : **\$0 à \$0.14 / mois**.
> 2. **Cloudflare R2 — juridiction EU** : **$0.015 à $0.0185 / Go / mois** (10 premiers Go gratuits, egress toujours gratuit à $0/Go). Pour ~5–20 Go : **\$0 à \$0.37 / mois**.
>
> **Recommandation** : Backblaze B2 EU Central (coût minimal, idéal pour sauvegarde froide/chiffrée via `rclone crypt` depuis une tâche GitHub Actions privée ou un petit script planifié).
