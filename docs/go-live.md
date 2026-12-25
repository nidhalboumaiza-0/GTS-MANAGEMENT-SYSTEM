# Checklist de mise en production (`docs/go-live.md`)

> Un seul geste par case. À cocher dans l'ordre le jour de la mise en production. **Ne rien déployer ni acheter avant d'avoir validé chaque point.**

## 1. Rendre le dépôt privé
- [ ] Passer le dépôt GitHub `GTS-MANAGEMENT-SYSTEM` en **Private**.

## 2. Vérifier et activer les services payants (prix relus le 2026-12-25)
- [ ] Relire les tarifs officiels le jour J avant de payer.
- [ ] **Supabase Pro** : à partir de **$25 / mois** (inclut $10 de crédit compute Micro, ~8 Go DB, 100 Go Storage, sauvegardes DB quotidiennes 7 jours — **sans les fichiers Storage**).
- [ ] **Vercel Pro** : **$20 / mois** pour 1 siège (inclut $20 de crédit d'usage, 1 To egress, Schedules avec fuseau horaire `Africa/Tunis`).
- [ ] Dans Vercel → *Settings → Members → Collaboration*, choisir **"Manual Approval"**, pour que personne ne devienne un siège payant sans mon accord.
- [ ] Vérifier qu'un seul siège payant (le vôtre) est actif sur Vercel.
- [ ] Vérifier que mon compte Vercel est bien connecté au compte GitHub qui fait les commits : pour un dépôt privé, Vercel refuse les commits d'un auteur qui n'est pas membre de l'équipe (https://vercel.com/docs/git#deploying-private-git-repositories).
- [ ] **Budget IA Anthropic** : **$10 / mois** (plafond dans l'application + limite mensuelle chez Anthropic).
- [ ] **Total estimé** : environ **$55 / mois HT** (hors éventuelle sauvegarde Storage externe ~$0–$0.50/mois).

## 3. Créer le projet Supabase de production (UE, zéro fausse donnée)
- [ ] Créer un nouveau projet Supabase en région **EU (`eu-west-1` Dublin)**.
- [ ] Désactiver l'inscription publique (*Authentication → Sign In / Providers → Allow new users to sign up = OFF*).
- [ ] Activer les règles de mot de passe fort (*Authentication → Policies / Password settings* : longueur min 10+).
- [ ] Lier ce projet localement puis pousser **toutes** les migrations dans l'ordre (`supabase db push --remote`) — sans `--remote`, la CLI Supabase touche une base **locale**. Toujours lire la ligne **`Target:`** affichée avant de confirmer. La configuration initiale est incluse sans `seed.sql` (migration `20261218010050`).
- [ ] **ATTENTION** : `supabase link` pointe maintenant vers la **PRODUCTION** sur ce PC. Reliez immédiatement le projet de développement (`supabase link --project-ref qefnicuuhtnakbuiujuq`) et vérifiez avec `supabase migration list --remote` (en lisant la ligne **`Target:`**), sinon les migrations du prochain module partiront en production.
- [ ] Vérifier que les buckets `student-files` et `pdf-templates` sont **privés** (`public = false`).
- [ ] **Important (terminal local)** : les scripts lisent les variables déjà présentes dans le terminal **avant** `.env.local`. Pour cibler la production depuis votre PC sans modifier `.env.local`, définissez `NEXT_PUBLIC_SUPABASE_URL` et `SUPABASE_SECRET_KEY` dans la session terminal courante (PowerShell : `$env:NEXT_PUBLIC_SUPABASE_URL="https://<prod-ref>.supabase.co"`; Bash : `export NEXT_PUBLIC_SUPABASE_URL="https://<prod-ref>.supabase.co"`) et vérifiez bien l'hôte affiché avant de répondre `y`.
- [ ] Importer le catalogue des universités (`scripts/import-universities.ts`). Le script affiche l'hôte Supabase cible et demande confirmation (ajouter `--yes` en non-interactif).
- [ ] Importer le catalogue visa et bourses (`scripts/import-visa-scholarships.ts`). Le script affiche l'hôte Supabase cible et demande confirmation.
- [ ] Créer le premier compte administrateur avec `scripts/create-admin.ts` (`npx tsx scripts/create-admin.ts --email "dir@agence.tn" --name "Nom"`).
- [ ] Vérifier que le premier compte administrateur est créé sans erreur `permission denied`.
- [ ] **Fermer le terminal** juste après les imports et la création du premier administrateur, pour que l'adresse et la clé secrète de production n'y restent pas.
- [ ] Ne charger **aucune** fausse donnée (`fake-data.ts` interdit en production).

## 4. Clés IA officielles (retirer le proxy de test)
- [ ] Créer une clé API officielle **Anthropic** et définir une limite mensuelle (ex. **$10**) dans la console Anthropic.
- [ ] Créer une clé API **Groq** dédiée à la dictée vocale (`whisper-large-v3-turbo`) avec une limite de dépense.
- [ ] Renseigner `ANTHROPIC_API_KEY`, `AI_FAST_MODEL`, `AI_STRONG_MODEL`, `GROQ_API_KEY`, `GROQ_STT_MODEL` dans Vercel (Production).
- [ ] Renseigner `AI_ALLOW_IDENTITY_DOCUMENTS=true` dans Vercel (Production) : sans cette valeur `true`, l'IA ne peut pas lire les passeports pour pré-remplir les formulaires. À activer **uniquement** avec la clé officielle Anthropic, et **uniquement** pour les étudiants dont la date de consentement écrit est enregistrée.
- [ ] Vérifier que `ANTHROPIC_BASE_URL` est **vide / supprimé** en production (l'app refusera de démarrer si ce n'est pas `https://api.anthropic.com`).
- [ ] Révoquer / supprimer la clé temporaire **OpenRouter** de test.

## 5. Secrets de production et sauvegarde de la clé de chiffrement
- [ ] Générer un nouveau `CRON_SECRET` aléatoire d'au moins **32 caractères** (`openssl rand -hex 32`).
- [ ] Renseigner `INBOX_EMAIL` et `INBOX_APP_PASSWORD` (mot de passe d'application Gmail, accès lecture seule). **Important (SPEC A9)** : cette boîte doit être une **nouvelle adresse Gmail dédiée** qui ne reçoit **que** les e-mails transférés des étudiants (jamais une boîte personnelle ou ancienne). Au tout premier passage, la synchronisation lit uniquement les **30 derniers jours** (`email_sync_start_days`, réglable dans `/config/settings`).
- [ ] Générer une **NOUVELLE** clé `CREDENTIALS_ENCRYPTION_KEY` (32 octets en base64 : `openssl rand -base64 32`).
- [ ] Conserver une copie hors ligne / coffre-fort (gestionnaire de mots de passe) de `CREDENTIALS_ENCRYPTION_KEY` : **sans elle, les mots de passe des e-mails de candidature enregistrés sont définitivement perdus**.
- [ ] Renseigner `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` (projet production, jamais le projet dev `qefnicuuhtnakbuiujuq`).

## 6. Domaine, première connexion et vérification (5 min)
- [ ] Connecter le domaine de l'agence sur Vercel (HTTPS automatique).
- [ ] Déclencher le premier déploiement Production et vérifier qu'il démarre sans erreur d'environnement.
- [ ] Se connecter avec le compte administrateur et changer le mot de passe initial.
- [ ] Vérifier rapidement chaque écran : **Tableau de bord**, **Statistiques**, **Étudiants**, une fiche étudiant (upload, photo, onglet Candidatures, Visa, Bourses, Emails, Formulaires PDF), **Universités**, **Digest**, **E-mails à vérifier**, **Mises à jour du catalogue**, **Assistant**, **`/config/ai-usage`**, **`/config/health`**.
- [ ] Vérifier les **Schedules** dans le dashboard Vercel (`email-sync`, `email-sync-20h`, `reminders-and-digest`, `email-retention-dry-run`).

## 7. Tester la restauration sur un projet de test
- [ ] Suivre `docs/restore.md` pour restaurer une sauvegarde DB + fichiers Storage sur un projet Supabase de test.
- [ ] Vérifier l'ouverture d'un passeport, d'un formulaire PDF et l'affichage d'un mot de passe d'e-mail de candidature.
- [ ] Supprimer le projet de test une fois la vérification validée.

## 8. Avant le premier vrai étudiant (conformité & consentement)
- [ ] Faire signer le **consentement écrit** de chaque étudiant (stockage des pièces, lecture IA des e-mails et du passeport, traitement par des prestataires américains : Anthropic, Groq, Supabase, Vercel).
- [ ] Faire valider la question **INPDP** (loi tunisienne sur la protection des données personnelles et transfert hors Tunisie) par un avocat.
- [ ] Vérifier avec l'équipe que la règle **aucun relevé bancaire lu par l'IA** est comprise.

## 9. Test de la dictée vocale sur vrais téléphones
- [ ] Exécuter les 10 phrases de `docs/voice-test.md` sur un **iPhone (Safari)**.
- [ ] Exécuter les 10 phrases de `docs/voice-test.md` sur un **téléphone Android (Chrome)**.
- [ ] Remplir le tableau de résultats dans `docs/voice-test.md` et décider si `whisper-large-v3-turbo` suffit ou s'il faut passer à `whisper-large-v3`.
