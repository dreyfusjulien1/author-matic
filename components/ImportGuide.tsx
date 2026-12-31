import { Icon } from "./ui.tsx";

/** Tuto d'importation. Tous les exemples sont inventés et vérifiés par tests/import.test.ts. */
type Mark = "ok" | "warn" | "no";
const MARKS: Record<Mark, [string, "check" | "alert" | "x"]> = { ok: ["Ça marche", "check"], warn: ["À vérifier", "alert"], no: ["Ça ne marche pas", "x"] };
const Badge = ({ m }: { m: Mark }) => <span className={`tag ${m}`}><Icon n={MARKS[m][1]} />{MARKS[m][0]}</span>;

/** Un morceau de tableau, dessiné comme dans Excel. */
function Grid({ rows, head = true, label }: { rows: string[][]; head?: boolean; label: string }) {
  return <div className="xl" tabIndex={0} role="region" aria-label={label}><table><thead aria-hidden="true"><tr><th />{rows[0].map((_, i) => <th key={i}>{String.fromCharCode(65 + i)}</th>)}</tr></thead>
    <tbody>{rows.map((r, i) => <tr key={i} data-head={(head && i === 0) || undefined}><th aria-hidden="true">{i + 1}</th>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody></table></div>;
}
const Shot = ({ src, alt, w, h }: { src: string; alt: string; w: number; h: number }) => <a className="shot" href={`/tuto/${src}.webp`} target="_blank" title="Agrandir"><img src={`/tuto/${src}.webp`} alt={alt} width={w} height={h} loading="lazy" /></a>;

const YES: [string, string][] = [
  ["Un fichier Excel", ".xlsx, le format habituel d’Excel."], ["Un fichier CSV", "Avec des virgules ou des points-virgules."],
  ["Un tableau copié-collé", "Depuis Excel, Google Sheets, Word ou un email."], ["Une liste écrite", "Une personne par ligne : nom, diplômes, affiliation, email."],
];
const NO: [string, string][] = [
  ["Un PDF", "Copiez le tableau, puis collez-le."], ["Un document Word", "Copiez le tableau ou la liste, puis collez-les."],
  ["Un ancien fichier Excel (.xls)", "Dans Excel : Fichier, Enregistrer sous, puis .xlsx."], ["Une photo ou une capture d’écran", "Demandez le fichier d’origine."],
  ["Un fichier avec mot de passe", "Retirez le mot de passe, puis enregistrez."],
];
const COLUMNS: [string, string, string, string][] = [
  ["Nom et prénom", "Obligatoire", "Dans deux colonnes, ou ensemble dans une seule.", "Exemple · Jeanne"],
  ["Email", "Conseillé", "Le plus sûr pour reconnaître quelqu’un déjà sur le site.", "jeanne@example.org"],
  ["Affiliation", "Conseillé", "En anglais, comme dans l’article. S’il y en a plusieurs : une par ligne dans la case (Alt + Entrée).", "Demo Hospital, Lyon, France"],
  ["Conflits d’intérêts", "Conseillé", "« Aucun », ou le type de lien suivi de l’entreprise. Case vide : non renseigné.", "Consultant pour Abbott"],
  ["Centre et pays", "Facultatif", "Le pays s’écrit en français ou en anglais.", "CHU Démo · France"],
  ["Diplômes, ORCID", "Facultatif", "Les diplômes peuvent aussi suivre le nom.", "MD, PhD"],
];
type Case = { title: string; mark: Mark; rows: string[][]; head?: boolean; text: string };
const CASES: Case[] = [
  { title: "Le nom complet dans une seule colonne", mark: "ok", rows: [["Nom complet", "Email"], ["Dr Jeanne Exemple, MD, PhD", "jeanne@example.org"], ["Dr Marco Prova, MD", "marco@example.org"]], text: "Le titre, le prénom, le nom et les diplômes sont séparés tout seuls." },
  { title: "Le nom en premier, en majuscules", mark: "ok", rows: [["Investigateur", "Pays"], ["EXEMPLE Jeanne", "France"], ["PROVA Marco", "Italie"]], text: "Le site retrouve le prénom et remet le nom en minuscules." },
  { title: "Le centre écrit une seule fois", mark: "ok", rows: [["Centre", "Nom", "Prénom"], ["CHU Démo", "Exemple", "Jeanne"], ["", "Essai", "Paul"]], text: "Le centre du dessus est repris pour Paul Essai, et le site vous le signale." },
  { title: "Les conflits d’intérêts en phrase", mark: "ok", rows: [["Nom", "Prénom", "Conflits d’intérêts"], ["Exemple", "Jeanne", "Consultant pour Abbott et Edwards"], ["Prova", "Marco", "Aucun"]], text: "Deux liens sont créés pour Jeanne, et « Aucun » pour Marco. Relisez toujours cette colonne." },
  { title: "Une liste collée, sans tableau", mark: "ok", rows: [["Jeanne Exemple, MD, Demo Hospital, Lyon, France, jeanne@example.org"], ["Marco Prova, MD, Demo Hospital, Rome, Italy, marco@example.org"]], head: false, text: "Copiez la liste depuis Word ou un email, puis collez-la sous le cadre." },
  { title: "« Oui » ou « voir formulaire »", mark: "warn", rows: [["Nom", "Prénom", "Conflits d’intérêts"], ["Exemple", "Jeanne", "Oui"], ["Prova", "Marco", "voir formulaire"]], text: "Les personnes sont importées, mais leurs liens restent à saisir : il manque l’entreprise." },
  { title: "Un nom sans prénom", mark: "warn", rows: [["Nom complet", "Pays"], ["Exemple", "France"], ["Marco Prova", "Italie"]], text: "La première ligne est signalée « prénom manquant ». Cliquez sur « Corriger » pour l’ajouter." },
  { title: "Deux personnes dans la même case", mark: "no", rows: [["Nom complet", "Pays"], ["Jeanne Exemple et Paul Essai", "France"]], text: "Mettez une personne par ligne." },
  { title: "Un tableau couché", mark: "no", rows: [["Nom", "Exemple", "Prova"], ["Prénom", "Jeanne", "Marco"], ["Email", "jeanne@example.org", "marco@example.org"]], head: false, text: "Les personnes doivent être en lignes, pas en colonnes." },
  { title: "La ligne d’auteurs d’un article", mark: "no", rows: [["Jeanne Exemple1, Marco Prova2, Paul Essai1,2"]], head: false, text: "Mettez une personne par ligne, avec son affiliation à côté." },
];
const STEPS: [string, React.ReactNode, string, string, number, number][] = [
  ["Choisissez où ajouter les personnes", <><b>Collaborateurs</b> les ajoute à la liste générale. <b>Nouvelle étude</b> et <b>Étude existante</b> les ajoutent aussi comme auteurs, dans l’ordre du tableau. Choisissez ensuite le projet de recherche.</>, "1-destination", "Le choix entre Collaborateurs, Nouvelle étude et Étude existante", 1028, 109],
  ["Déposez le tableau", <>Glissez le fichier dans le cadre, ou cliquez sur <b>Choisir un fichier</b>. Pour une liste, collez-la dessous, puis cliquez sur <b>Lire ce texte</b>.</>, "2-depot", "Le cadre où déposer le fichier et la zone où coller une liste", 1028, 487],
  ["Relisez ce que le site a compris", <>Rien n’est encore enregistré. <b>Corriger</b> modifie une ligne, <b>Écarter</b> la laisse de côté. Une colonne mal comprise se change dans <b>Colonnes reconnues</b>.</>, "3-lecture", "Le tableau lu par le site, une ligne par personne", 1028, 681],
  ["Répondez aux questions", <>Si un nom ressemble à une fiche existante, le site demande si c’est la même personne. Tant que vous n’avez pas répondu, l’import reste bloqué.</>, "4-question", "La question « Est-ce la même personne ? » avec ses deux réponses", 1026, 179],
  ["Importez", <>Cliquez sur le bouton bleu en bas. Le site indique combien de fiches ont été créées et combien existaient déjà.</>, "5-resultat", "Le bilan de l’import", 720, 258],
];
const TAGS: [string, string, string][] = [
  ["info", "Nouvelle fiche", "La personne n’est pas sur le site : sa fiche sera créée."], ["ok", "Déjà dans la base", "Elle est reconnue : aucune fiche en double."],
  ["warn", "Est-ce la même personne ?", "Le nom est proche d’une fiche existante : à vous de choisir."], ["", "En double avec le n° 1", "La personne est deux fois dans votre tableau : une seule est gardée."],
];
const FAQ: [string, string][] = [
  ["Les personnes reçoivent-elles un email ?", "Non. L’import n’envoie rien. Les emails partent seulement depuis l’étude, onglet Envoi."],
  ["Une fiche existante peut-elle être modifiée ?", "Ses informations ne sont jamais remplacées. Si vous cochez « Compléter » en bas de l’écran, seuls ses champs vides sont remplis."],
  ["Et si j’importe deux fois le même tableau ?", "Les personnes sont reconnues : rien n’est ajouté en double."],
  ["Et si je me trompe ?", "Avant de cliquer sur le bouton bleu, rien n’est enregistré. Après, corrigez les fiches ou l’étude comme d’habitude. En dernier recours, Réglages permet de revenir à la sauvegarde de la nuit, mais tout ce qui a été fait depuis est alors perdu."],
  ["Combien de personnes à la fois ?", "500 par tableau, et un fichier de 4 Mo au maximum. Au-delà, faites deux tableaux."],
  ["Mon fichier a plusieurs feuilles", "Le site choisit celle qui contient les personnes. Vous pouvez en changer en haut de l’écran."],
];

export function ImportGuide({ onStart }: { onStart: () => void }) {
  return <div className="guide">
    <nav className="chips" aria-label="Sommaire du tuto">{[["video", "La vidéo"], ["fichiers", "Ce qui s’importe"], ["tableau", "Préparer le tableau"], ["exemples", "Exemples"], ["etapes", "Pas à pas"], ["questions", "Questions"]].map(([id, l]) => <a key={id} className="chip" href={`#${id}`}>{l}</a>)}</nav>

    <section id="video"><h2>Un import, du début à la fin</h2><p className="lead">Une vraie démonstration sur le site, sans son, avec des personnes inventées.</p>
      <video controls muted playsInline preload="none" poster="/tuto/import.webp" width={1600} height={1100} aria-label="Démonstration muette d’un import, expliquée étape par étape plus bas"><source src="/tuto/import.mp4" type="video/mp4" /></video></section>

    <section id="fichiers"><h2>Ce qu’on peut importer</h2>
      <div className="grid2 two"><div className="card yes"><h3><Icon n="check" />Accepté</h3><ul>{YES.map(([a, b]) => <li key={a}><b>{a}</b><span>{b}</span></li>)}</ul></div>
        <div className="card nope"><h3><Icon n="x" />Refusé, et quoi faire</h3><ul>{NO.map(([a, b]) => <li key={a}><b>{a}</b><span>{b}</span></li>)}</ul></div></div></section>

    <section id="tableau"><div className="row between wrap"><h2>Préparer le tableau</h2><a className="btn" href="/api/import/modele" download><Icon n="dl" />Télécharger un modèle vide</a></div>
      <p className="lead">L’idéal : les titres sur la première ligne, puis <b>une ligne par personne</b>. L’ordre et le nom exact des colonnes n’ont pas d’importance.</p>
      <Grid label="Exemple de tableau idéal" rows={[["Nom", "Prénom", "Email", "Centre", "Affiliation", "Conflits d’intérêts"], ["Exemple", "Jeanne", "jeanne@example.org", "CHU Démo", "Demo Hospital, Lyon, France", "Aucun"], ["Prova", "Marco", "marco@example.org", "Rome Demo", "Demo Hospital, Rome, Italy", "Consultant pour Abbott"], ["Essai", "Paul", "paul@example.org", "CHU Démo", "Demo Hospital, Lyon, France", ""]]} />
      <ul className="needs">{COLUMNS.map(([a, k, b, c]) => <li key={a}><div><b>{a}</b><span className={`tag ${k === "Obligatoire" ? "no" : k === "Conseillé" ? "info" : ""}`}>{k}</span></div><p>{b}</p><code>{c}</code></li>)}</ul></section>

    <section id="exemples"><h2>Exemples</h2><p className="lead">Vos tableaux n’ont pas besoin d’être parfaits. Voici ce que le site comprend, et ce qu’il ne comprend pas.</p>
      <div className="cases">{CASES.map((c) => <article key={c.title} className="card"><div className="row between wrap"><h3>{c.title}</h3><Badge m={c.mark} /></div><Grid label={c.title} rows={c.rows} head={c.head} /><p>{c.text}</p></article>)}</div></section>

    <section id="etapes"><h2>Pas à pas</h2>
      <ol className="steps">{STEPS.map(([t, d, src, alt, w, h], i) => <li key={src}><span className="n serif" aria-hidden="true">{i + 1}</span><div><h3>{t}</h3><p>{d}</p><Shot src={src} alt={alt} w={w} h={h} />
        {i === 2 && <dl className="legend">{TAGS.map(([c, a, b]) => <div key={a}><dt><span className={`tag ${c}`}>{a}</span></dt><dd>{b}</dd></div>)}</dl>}</div></li>)}</ol>
      <button className="btn main big" onClick={onStart}>Importer un tableau</button></section>

    <section id="questions"><h2>Questions</h2><div className="faq">{FAQ.map(([a, b]) => <details key={a}><summary>{a}<Icon n="down" /></summary><p>{b}</p></details>)}</div></section>
  </div>;
}
