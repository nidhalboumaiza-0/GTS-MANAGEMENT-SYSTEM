# Voice Transcription Test — Tunisian Dialect (Module 18)

Manual field test script for the owner to read aloud on **iPhone (Safari)** and **Android (Chrome)**.
All names, universities, dates, and amounts below are **invented demo values**.

- **Overall Tunisian dialect accuracy:** `NOT TESTED`
- **iPhone Safari (`audio/mp4`):** `NOT TESTED`
- **Android Chrome (`audio/webm;codecs=opus`):** `NOT TESTED`
- **Model checked:** `whisper-large-v3-turbo` (`$0.04/hour`, 10s minimum, checked 2026-12-25)

## 10 Test Sentences (Tunisian Dialect + French)

| # | Sentence to Read | Language Setting | Expected Key Details | Actual Transcript | Correct? (Y/N) | Notes |
|---|---|---|---|---|---|---|
| 1 | "Yaatik essaha, chnowa naqes fel dossier mtaa **Rami Demo Ben Youssef**?" | العربية (تونسي) | `Rami Demo Ben Youssef`, missing docs | | | |
| 2 | "Hab nebaath relance l'université de **Lyon Demo**, candidature envoyée le **14 février 2027**." | Automatique | `Lyon Demo`, `14/02/2027` | | | |
| 3 | "Qadech khallset l'agence **frais de dossier** pour **Salma Test Gharbi** ? **75 euros** walla **250 dinars** ?" | العربية (تونسي) | `Salma Test Gharbi`, `75 EUR` / `250 TND` | | | |
| 4 | "Aatini les étudiants eli acceptés fi **Politecnico Demo** en Master Informatique." | العربية (تونسي) | `Politecnico Demo`, Master Informatique | | | |
| 5 | "Rendez-vous **Campus France** mtaa **Yassin Test Trabelsi** le **03 mars 2027** à 10h30." | Français | `Campus France`, `Yassin Test Trabelsi`, `03/03/2027`, `10h30` | | | |
| 6 | "Chouf el mail eli ja men **Université de Bordeaux Demo**, est-ce que demande **releve de notes** ?" | Automatique | `Université de Bordeaux Demo`, relevé de notes | | | |
| 7 | "Qadech le taux d'acceptation fi **Allemagne** lel **Licence** ? Aatini el chiffre exact." | العربية (تونسي) | Allemagne, Licence, taux d'acceptation | | | |
| 8 | "Prépare brouillon email lel **consulat** bash notelbou **délai** lel dossier de **Nour Test Mansouri**." | العربية (تونسي) | consulat, délai, `Nour Test Mansouri` | | | |
| 9 | "Est-ce que **Fares Demo Jaziri** andou **bourse** walla **garant financier** pour la **Suisse** ?" | Automatique | `Fares Demo Jaziri`, bourse, garant, Suisse | | | |
| 10 | "Remplis le **formulaire visa** pour **Lina Demo Khelifi** avec l'acceptation du **22 janvier 2027**." | Français | formulaire visa, `Lina Demo Khelifi`, `22/01/2027` | | | |
