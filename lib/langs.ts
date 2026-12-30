import { countries, fold } from "./names.ts";

/**
 * Langue des emails, selon le pays de l'auteur. L'anglais sert pour tous les autres pays, et pour ceux qui ont
 * plusieurs langues (Canada, Suisse, Belgique) : le pays ne dit pas laquelle parle le médecin.
 */
export type Lang = "en" | "fr" | "de" | "it" | "es" | "nl" | "pt";
const COUNTRIES: Record<Exclude<Lang, "en">, string[]> = {
  fr: ["france", "monaco"], de: ["germany", "deutschland", "allemagne", "austria", "osterreich", "autriche"], it: ["italy", "italia", "italie"],
  es: ["spain", "espana", "espagne", "mexico", "argentina", "chile", "colombia", "peru", "uruguay"], nl: ["netherlands", "nederland", "pays-bas", "holland"], pt: ["portugal", "brazil", "brasil", "bresil"],
};
export function langOf(country: string): Lang {
  const found = new Set(countries(country).map((c) => { const x = fold(c).replace(/^the /, ""); return (Object.keys(COUNTRIES) as (keyof typeof COUNTRIES)[]).find((l) => COUNTRIES[l].includes(x)) ?? "en"; }));
  return found.size === 1 ? [...found][0] : "en";
}

type Who = { first: string; last: string; rank: string };
type Words = {
  name: string;
  /** Message d'une étude, copié par l'administrateur. L'anglais est celui de l'étude (lib/mail.ts), modifiable. */
  study: { subject: string; body: string };
  /** Lien personnel, envoyé par le site. */
  link: { hello: (v: Who) => string; study: (title: string) => string; profile: string; days: (n: number) => string; ignore: string; open: string; subject: (group: string) => string; subjectProfile: string };
};
const ranked = (v: Who, prof: string) => [v.rank === "Pr" || v.rank === "Prof" ? prof : v.rank, v.last].filter(Boolean).join(" ");
const full = (v: Who) => `${v.first} ${v.last}`.trim();

/** Les salutations évitent d'accorder au masculin ou au féminin : la fiche ne le dit pas. */
export const LANGS: Record<Lang, Words> = {
  en: {
    name: "Anglais", study: { subject: "", body: "" },
    link: {
      hello: (v) => `Dear ${ranked(v, "Prof")},`, study: (t) => `Please use your personal link to review your details and confirm your co-authorship of “${t}”.`, profile: "Please use your personal link to review and update your author profile.",
      days: (n) => `This link opens your own profile only and works for ${n} days. Please do not forward it.`, ignore: "If you did not ask for this email, you can ignore it.", open: "Open my profile",
      subject: (g) => `Your personal link${g ? `: ${g} manuscript` : " to a manuscript"}`, subjectProfile: "Your personal link to your author profile",
    },
  },
  fr: {
    name: "Français",
    study: {
      subject: "Confirmation de votre participation comme co-auteur ({collectif})",
      body: `Chers amis, chers collègues,

Vous trouverez ci-joint un nouveau manuscrit intitulé « {titre} », issu de notre collaboration {collectif}.

Merci d’ouvrir le lien ci-dessous (page en anglais) et de saisir votre nom. Vous recevrez alors par email un lien personnel vers votre fiche, pour :
- Confirmer que vous acceptez d’être co-auteur de ce manuscrit
- Vérifier vos titres et vos affiliations
- Compléter votre déclaration de liens d’intérêt ICMJE (le formulaire est généré pour vous)

{lien}

Cela prend environ deux minutes. Merci encore pour votre précieuse contribution.

Bien cordialement.`,
    },
    link: {
      hello: (v) => `Bonjour ${ranked(v, "Pr")},`, study: (t) => `Voici votre lien personnel pour vérifier vos informations et confirmer que vous êtes co-auteur de « ${t} ».`, profile: "Voici votre lien personnel pour vérifier et mettre à jour votre fiche d’auteur.",
      days: (n) => `Ce lien n’ouvre que votre fiche et fonctionne pendant ${n} jours. Merci de ne pas le transférer.`, ignore: "Si vous n’avez pas demandé cet email, vous pouvez l’ignorer.", open: "Ouvrir ma fiche",
      subject: (g) => `Votre lien personnel${g ? ` : manuscrit ${g}` : " vers un manuscrit"}`, subjectProfile: "Votre lien personnel vers votre fiche d’auteur",
    },
  },
  de: {
    name: "Allemand",
    study: {
      subject: "Bestätigung Ihrer Koautorenschaft ({collectif})",
      body: `Liebe Kolleginnen und Kollegen,

anbei erhalten Sie ein neues Manuskript mit dem Titel „{titre}“, das aus unserer Zusammenarbeit {collectif} hervorgegangen ist.

Bitte öffnen Sie den folgenden Link (Seite auf Englisch) und geben Sie Ihren Namen ein. Sie erhalten dann per E-Mail einen persönlichen Link zu Ihrem Profil, um:
- Ihre Koautorenschaft an diesem Manuskript zu bestätigen
- Ihre akademischen Titel und Affiliationen zu überprüfen
- Ihre ICMJE-Erklärung zu Interessenkonflikten auszufüllen (das Formular wird für Sie erstellt)

{lien}

Das dauert etwa zwei Minuten. Wir danken Ihnen nochmals herzlich für Ihren wertvollen Beitrag.

Mit freundlichen Grüßen`,
    },
    link: {
      hello: (v) => `Guten Tag ${ranked(v, "Prof.").replace(/^Dr /, "Dr. ")},`, study: (t) => `über Ihren persönlichen Link können Sie Ihre Angaben überprüfen und Ihre Koautorenschaft an „${t}“ bestätigen.`, profile: "über Ihren persönlichen Link können Sie Ihr Autorenprofil überprüfen und aktualisieren.",
      days: (n) => `Dieser Link öffnet nur Ihr eigenes Profil und ist ${n} Tage gültig. Bitte leiten Sie ihn nicht weiter.`, ignore: "Falls Sie diese E-Mail nicht angefordert haben, können Sie sie ignorieren.", open: "Mein Profil öffnen",
      subject: (g) => `Ihr persönlicher Link${g ? `: Manuskript ${g}` : " zu einem Manuskript"}`, subjectProfile: "Ihr persönlicher Link zu Ihrem Autorenprofil",
    },
  },
  it: {
    name: "Italien",
    study: {
      subject: "Conferma della Sua partecipazione come coautore ({collectif})",
      body: `Cari amici e colleghi,

in allegato trovate un nuovo manoscritto intitolato “{titre}”, nato dalla nostra collaborazione {collectif}.

Vi preghiamo di aprire il link qui sotto (pagina in inglese) e di inserire il vostro nome. Riceverete quindi via email un link personale al vostro profilo, per:
- Confermare che accettate di essere coautori di questo manoscritto
- Verificare i vostri titoli e le vostre affiliazioni
- Completare la dichiarazione ICMJE sui conflitti di interesse (il modulo viene generato per voi)

{lien}

Bastano circa due minuti. Vi ringraziamo ancora per il vostro prezioso contributo.

Cordiali saluti.`,
    },
    link: {
      hello: (v) => `Gentile ${full(v)},`, study: (t) => `ecco il Suo link personale per verificare i Suoi dati e confermare la Sua partecipazione come coautore di “${t}”.`, profile: "ecco il Suo link personale per verificare e aggiornare il Suo profilo autore.",
      days: (n) => `Questo link apre solo il Suo profilo ed è valido per ${n} giorni. La preghiamo di non inoltrarlo.`, ignore: "Se non ha richiesto questa email, può ignorarla.", open: "Apri il mio profilo",
      subject: (g) => `Il Suo link personale${g ? `: manoscritto ${g}` : " a un manoscritto"}`, subjectProfile: "Il Suo link personale al profilo autore",
    },
  },
  es: {
    name: "Espagnol",
    study: {
      subject: "Confirmación de su coautoría ({collectif})",
      body: `Estimados amigos y colegas:

Adjuntamos un nuevo manuscrito titulado «{titre}», fruto de nuestra colaboración {collectif}.

Les rogamos que abran el siguiente enlace (página en inglés) y escriban su nombre. Recibirán entonces por correo electrónico un enlace personal a su perfil, para:
- Confirmar que aceptan ser coautores de este manuscrito
- Comprobar sus títulos y afiliaciones
- Completar su declaración de conflictos de intereses del ICMJE (el formulario se genera automáticamente)

{lien}

Solo lleva unos dos minutos. Les agradecemos de nuevo su valiosa contribución.

Un cordial saludo.`,
    },
    link: {
      hello: (v) => `Buenos días, ${full(v)}:`, study: (t) => `Este es su enlace personal para comprobar sus datos y confirmar su coautoría de «${t}».`, profile: "Este es su enlace personal para comprobar y actualizar su perfil de autor.",
      days: (n) => `Este enlace solo abre su propio perfil y es válido durante ${n} días. Le rogamos que no lo reenvíe.`, ignore: "Si no ha solicitado este correo, puede ignorarlo.", open: "Abrir mi perfil",
      subject: (g) => `Su enlace personal${g ? `: manuscrito ${g}` : " a un manuscrito"}`, subjectProfile: "Su enlace personal a su perfil de autor",
    },
  },
  nl: {
    name: "Néerlandais",
    study: {
      subject: "Bevestiging van uw coauteurschap ({collectif})",
      body: `Beste vrienden en collega’s,

In de bijlage vindt u een nieuw manuscript met de titel “{titre}”, voortgekomen uit onze samenwerking {collectif}.

Open de onderstaande link (pagina in het Engels) en vul uw naam in. U ontvangt dan per e-mail een persoonlijke link naar uw profiel, om:
- Te bevestigen dat u coauteur van dit manuscript wilt zijn
- Uw titels en affiliaties te controleren
- Uw ICMJE-belangenverklaring in te vullen (het formulier wordt voor u aangemaakt)

{lien}

Dit duurt ongeveer twee minuten. Nogmaals hartelijk dank voor uw waardevolle bijdrage.

Met vriendelijke groet`,
    },
    link: {
      hello: (v) => `Geachte ${full(v)},`, study: (t) => `Via uw persoonlijke link kunt u uw gegevens controleren en uw coauteurschap van “${t}” bevestigen.`, profile: "Via uw persoonlijke link kunt u uw auteursprofiel controleren en bijwerken.",
      days: (n) => `Deze link opent alleen uw eigen profiel en is ${n} dagen geldig. Stuur hem niet door.`, ignore: "Hebt u niet om deze e-mail gevraagd, dan kunt u hem negeren.", open: "Mijn profiel openen",
      subject: (g) => `Uw persoonlijke link${g ? `: manuscript ${g}` : " naar een manuscript"}`, subjectProfile: "Uw persoonlijke link naar uw auteursprofiel",
    },
  },
  pt: {
    name: "Portugais",
    study: {
      subject: "Confirmação da sua coautoria ({collectif})",
      body: `Caros amigos e colegas,

Enviamos em anexo um novo manuscrito intitulado “{titre}”, resultado da nossa colaboração {collectif}.

Pedimos que abram o link abaixo (página em inglês) e escrevam o vosso nome. Receberão então por email um link pessoal para o vosso perfil, para:
- Confirmar que aceitam ser coautores deste manuscrito
- Verificar os vossos títulos e afiliações
- Preencher a declaração de conflitos de interesses do ICMJE (o formulário é gerado automaticamente)

{lien}

Demora cerca de dois minutos. Agradecemos mais uma vez a vossa valiosa contribuição.

Com os melhores cumprimentos.`,
    },
    link: {
      hello: (v) => `Bom dia, ${full(v)},`, study: (t) => `Este é o seu link pessoal para verificar os seus dados e confirmar a sua coautoria de “${t}”.`, profile: "Este é o seu link pessoal para verificar e atualizar o seu perfil de autor.",
      days: (n) => `Este link abre apenas o seu perfil e é válido durante ${n} dias. Pedimos que não o reencaminhe.`, ignore: "Se não pediu este email, pode ignorá-lo.", open: "Abrir o meu perfil",
      subject: (g) => `O seu link pessoal${g ? `: manuscrito ${g}` : " para um manuscrito"}`, subjectProfile: "O seu link pessoal para o seu perfil de autor",
    },
  },
};
