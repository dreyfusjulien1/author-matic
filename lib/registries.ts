/** Projets de recherche suivis sur le site, appelés « registres » dans le code. En ajouter un : l'écrire ici et lui donner une couleur dans globals.css. */
export const REGISTRIES = ["TRIGISTRY", "MITRACURE"] as const;
export type Registry = (typeof REGISTRIES)[number];
export const isRegistry = (x: unknown): x is Registry => REGISTRIES.includes(x as Registry);
/** Registres cités dans le champ « Projet de recherche ou groupe » d'une étude, qui reste libre. */
export const registriesIn = (collective: string): Registry[] => REGISTRIES.filter((r) => collective.toUpperCase().includes(r));
/** Investigateurs du registre de l'étude. Une étude hors registre garde toute la base. */
export const inRegistries = <T extends { registries: string[] }>(people: T[], collective: string): T[] => {
  const names = registriesIn(collective);
  return names.length ? people.filter((p) => names.some((r) => p.registries.includes(r))) : people;
};
