# Author-matic : mémoire partagée

Lu par Claude à chaque session. Commun à Samuel et Julien, qui parlent français et ne sont pas développeurs : réponses simples, sans jargon.
Mets à jour le journal en bas après un changement important.

## Le site
Base de co-auteurs pour des articles multicentriques : collaborateurs, études, lien envoyé aux auteurs, documents générés (ICMJE, page de titre, conflits d'intérêts, annexe, Excel).
Interface en français pour les administrateurs, page auteur en anglais. Peu de texte, clair, soigné.

- Next.js (App Router), React, TypeScript, CSS simple dans `app/globals.css`.
- `lib/db.ts` : Neon si `DATABASE_URL` existe (en ligne), sinon Postgres embarqué dans `data/pg`.
- `lib/schema.ts` : tables. Appliqué automatiquement au démarrage : n'ajouter que des instructions rejouables (`if not exists`), jamais de suppression.
- `lib/registries.ts` : projets de recherche (TRIGISTRY, MITRACURE), appelés « registres » dans le code mais jamais à l'écran, une couleur chacun dans `globals.css`. Champ `registries` de la fiche, réglé par les administrateurs seulement, hors de ce que l'auteur certifie.
- `lib/auth.ts` : un compte par administrateur, invitations à usage unique. Le premier compte se crée seulement en local.
- Emails toujours en anglais (choix de Samuel : l'envoi par langue a été essayé puis retiré).
- `lib/orcid.ts` (choix), `lib/orcid-search.ts` (recherche) et `lib/orcid-fill.ts` (remplissage) : ORCID cherché par nom dans ORCID puis Crossref (articles). Rempli tout seul si l'établissement ou les publications en cardiologie concordent et qu'aucun homonyme ne peut être confondu, sinon proposé. Toujours modifiable à la main ; un ORCID effacé ne revient jamais tout seul. Seuls le prénom et le nom sont envoyés.
- `lib/docs/` : documents Word et Excel.
- `lib/import/` : import d'un tableau (Excel, CSV ou texte collé), écran `/importer` (`components/Import.tsx`). `columns.ts` reconnaît les colonnes, `people.ts` les noms, `coi.ts` les liens d'intérêt, `match.ts` les personnes déjà présentes, `run.ts` enregistre tout ou rien. Un doute se demande ou se signale, jamais deviné en silence. Une fiche existante n'est jamais remplacée : seuls ses champs vides se complètent, sur demande.
- Tuto d'importation : onglet « Tuto » (`components/ImportGuide.tsx`), captures et vidéo dans `public/tuto/`, personnes inventées. Si l'import change, mettre à jour le tuto et ses exemples (contrôlés dans `tests/import.test.ts`).
- `lib/backup.ts` : sauvegardes de la base (Réglages), chaque nuit par Vercel (`vercel.json`), gardées dans la table `backups`. Une nouvelle table importante doit être ajoutée à `TABLES`.
- En ligne : https://author-matic.vercel.app (Vercel et Neon sur les comptes de Julien, région Frankfurt). Republié à chaque envoi sur `main`.

## Règles
- **Le dépôt est public.** Jamais de nom d'auteur, d'email, de document, d'extrait de la base ni de code d'accès dans le code, les tests, ce fichier ou les messages Git. Exemples inventés, en `@example.org`.
- **Le site est en ligne et utilisé.** Tester avant de finir : ce qui passe les contrôles est publié à la fin de la réponse (`.claude/hooks/sync.sh`). Ne pas contourner ces contrôles.
- **Ne jamais mettre `DATABASE_URL` sur un ordinateur** : les essais modifieraient les vraies données. L'adresse de Neon ne vit que dans Vercel.
- L'ICMJE n'est certifié et daté que si l'auteur a confirmé lui-même.
- Chaque auteur n'ouvre que sa fiche (choix de Samuel) : il choisit son nom, reçoit par email un lien personnel (30 jours), et son appareil reste reconnu (`lib/access.ts`). L'email part de l'adresse Gmail du site (`lib/send.ts`).
- `GMAIL_USER` et `GMAIL_APP_PASSWORD` ne vivent que dans Vercel, jamais dans le code ni dans une conversation. Sur un ordinateur, rien ne part : voir http://localhost:3211/emails-essai.
- Le lien d'une étude ne montre que les auteurs de cette étude : personne ne peut s'y ajouter ni créer de fiche (choix de Samuel). Seul le lien général (Réglages) permet de créer une fiche.

## Essayer une modification
`npm install`, `npm run demo` (personnes inventées), puis `npm run dev:test` : http://localhost:3211. Contrôles : `npm run typecheck` et `npm test`.

## Journal
- 2026-12-28 : adaptation à Neon, deux comptes administrateur, transfert et synchronisation préparés. Mise en ligne pas encore faite.
- 2026-12-28 : code envoyé sur le dépôt public de Julien, envoi automatique actif. Prochaine étape : relier Vercel et Neon (`MISE-EN-LIGNE.md`, étape 5).
- 2026-12-28 : site en ligne, données transférées sur Neon. Les données des ordinateurs ne servent plus.
- 2026-12-28 : saisie des liens d'intérêt refaite (`components/Disclosures.tsx`) : un seul cadre, en partant du type de lien ou de l'entreprise, puis « Ajouter à la liste ». Suggestions dès la première lettre (`lib/companies.ts`). Essai avant publication : copie dans `data/apercu`, jamais envoyée.
- 2026-12-29 : lien d'une étude réservé à ses auteurs (`studyAuthor` dans `lib/portal.ts`), plus de demande pour rejoindre une étude. Les anciennes demandes restent à accepter ou refuser dans l'étude.
- 2026-12-29 : liens personnels par email mis en ligne. Un auteur sans email valide : l'administrateur crée son lien dans l'étude, onglet Envoi.
- 2026-12-29 : une personne refusée par un administrateur n'apparaît plus dans l'étude (`KEPT` dans `lib/repo.ts`). Un auteur qui refuse lui-même est montré à part, sous la liste.
- 2026-12-30 : sauvegarde automatique chaque nuit, restauration en un clic et ajout d'un fichier de sauvegarde dans Réglages. Copie hebdomadaire vers le Gmail du site, à activer par un administrateur. Les comptes et mots de passe n'y sont pas. Le code, lui, est gardé par GitHub et Vercel.
- 2026-12-30 : registres TRIGISTRY et MITRACURE. Cases dans la liste des collaborateurs, filtre, sélection groupée, export Excel, études par registre. Fiches existantes placées dans TRIGISTRY ; une fiche créée par son auteur attend un choix (« Sans registre »). L'annexe d'une étude liste les investigateurs de son registre, plus toute la base. Tout auteur d'une étude rejoint automatiquement son registre, sans quitter l'autre (`lib/enroll.ts`).
- 2026-12-30 : 110 investigateurs MITRACURE ajoutés en ligne (85 nouvelles fiches, 25 déjà dans TRIGISTRY), sans étude ni bouton d’import, en passant par une sauvegarde complétée puis restaurée (Réglages). Liens d’intérêt ajoutés, jamais retirés.
- 2026-12-30 : « Registres » devient « Projets de recherche », « Type de centre » devient « Type de population par centre ». Filtres : seulement les pays présents dans le projet affiché, avec leur nombre. Emails selon le pays, avec un envoi par langue dans l'étude (onglet Envoi). ORCID sur les fiches, dans l'Excel et sur la page auteur (facultatif).
- 2026-12-30 : recherche ORCID élargie aux publications (environ 3 fiches sur 4 remplies). Automatique à la création d'une fiche, plus un bouton « Chercher l'ORCID » pour les administrateurs.
- 2026-12-31 : emails selon le pays retirés, tout repart en anglais comme avant.
- 2026-12-31 : import d'un tableau en ligne, vers les collaborateurs, une nouvelle étude ou une étude existante, dans l'ordre du tableau et sans doublon. Onglet « Tuto » avec vidéo, exemples et modèle Excel à télécharger.
