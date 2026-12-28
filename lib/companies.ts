import { fold, norm } from "./names.ts";

/** Grandes entreprises de la cardiologie, proposées dès la première lettre en plus de celles déjà saisies. */
export const CARDIOLOGY = `
4C Medical Technologies; Abbott; Abbott Vascular; Abiomed; Alnylam Pharmaceuticals; Amarin; Amgen; Amicus Therapeutics; Ancora Heart; Anteris Technologies; Artivion; Asahi Intecc; AstraZeneca; AtriCure;
B. Braun; Bayer; Baylis Medical; Biosense Webster; Biosensors International; Biotronik; Boehringer Ingelheim; Boston Scientific; Bracco; BridgeBio; Bristol Myers Squibb;
Canon Medical Systems; Cardiac Dimensions; Cardiovalve; Chiesi; Circle Cardiovascular Imaging; Cook Medical; Corcym; Cordis; CoreMedic; CroíValve; CSL Behring; CSL Vifor; CVRx; Cytokinetics;
Daiichi Sankyo; Edwards Lifesciences; Eli Lilly; Esaote; Esperion; Ferrer; Fujifilm; GE HealthCare; Getinge; GSK; Guerbet; HeartFlow; HighLife Medical;
Idorsia; Impulse Dynamics; InnovHeart; Innoventric; inQB8 Medical Technologies; Ionis Pharmaceuticals; iRhythm; Janssen; JenaValve; Jenscare; Johnson & Johnson MedTech; Laza Medical; Lantheus; LifeTech Scientific; LivaNova;
Medtronic; Menarini; Merck; Merck KGaA; Meril Life Sciences; MicroPort; MSD; NeoChord; Neovasc; Novartis; Novo Nordisk; NVT; Occlutech; Omron; Organon;
P+F Products + Features; Peijia Medical; Penumbra; Pfizer; Philips; PiCardia; Pie Medical Imaging; Polares Medical; Recordati; ReCor Medical; Regeneron; Roche; Roche Diagnostics;
Samsung Medison; Sanofi; Servier; Shockwave Medical; Siemens Healthineers; Silence Therapeutics; SMT (Sahajanand Medical Technologies); Stryker; Teleflex; Terumo; TOMTEC Imaging Systems; TriCares;
Ultromics; Us2.ai; V-Wave; Valgen Medtech; VDyne; Venus Medtech; Viatris; Vivasure Medical; W. L. Gore & Associates; ZOLL Medical`.split(";").map((s) => s.trim());
const MAJOR = new Set(CARDIOLOGY.map(norm));

/** Réunit les deux listes, sans doublon de casse, d'accent ou de ponctuation. */
export function withCardiology(used: string[]): string[] {
  const all = new Map(CARDIOLOGY.map((c) => [norm(c), c]));
  for (const c of used) if (norm(c) && !all.has(norm(c))) all.set(norm(c), c);
  return [...all.values()].sort((a, b) => fold(a).localeCompare(fold(b), "en"));
}

/** Suggestions pour un début de nom : nom exact, puis ce qui commence ainsi, puis un mot qui commence ainsi ; ailleurs dans le nom à partir de 3 lettres.
 *  À égalité, les grandes entreprises passent devant : la première suggestion est celle qu'Entrée choisit. */
export function suggest(companies: string[], typed: string, max = 40): string[] {
  const t = fold(typed.trim());
  if (!t) return [];
  const rank = (c: string) => {
    const f = fold(c);
    return norm(c) === norm(typed) ? 0 : f.startsWith(t) ? 1 : f.split(/[^\p{L}\p{N}]+/u).some((w) => w.startsWith(t)) ? 2 : t.length > 2 && f.includes(t) ? 3 : 9;
  };
  return companies.map((c) => ({ c, r: rank(c) })).filter((x) => x.r < 9).sort((a, b) => a.r - b.r || Number(MAJOR.has(norm(b.c))) - Number(MAJOR.has(norm(a.c)))).slice(0, max).map((x) => x.c);
}
