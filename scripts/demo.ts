/** Base d'essai avec des personnes inventées, pour travailler sur le site sans les vraies données : npm run demo, puis npm run dev:test. */
process.env.DATA_DIR = "data/test";
delete process.env.DATABASE_URL;
const { getDb, q, tx } = await import("../lib/db.ts");
const { saveProfile } = await import("../lib/save.ts");
const { MAIL_BODY, MAIL_SUBJECT } = await import("../lib/mail.ts");

if ((await q("select 1 from authors limit 1")).length) console.log("La base d'essai contient déjà des fiches : rien n'a changé.");
else {
  const people = [
    ["Prof", "Ada", "Exemple", "MD, PhD", "France", "Paris Démo", "Department of Cardiology, Demo Hospital, Paris, France", "some"],
    ["Dr", "Bruno", "Essai", "MD", "Italy", "Rome Demo", "Cardiology Unit, Demo Hospital, Rome, Italy", "none"],
    ["Dr", "Clara", "Modèle", "MD, MSc", "Spain", "Madrid Demo", "Heart Institute, Demo Hospital, Madrid, Spain", "unknown"],
    ["Prof", "David", "Fictif", "MD, PhD", "France", "Paris Démo", "Department of Cardiology, Demo Hospital, Paris, France", "none"],
  ] as const;
  await tx(async (t) => {
    const ids: string[] = [];
    for (const [title, first_name, last_name, degrees, country, center, aff, coi] of people) ids.push(await saveProfile(t, null, {
      title, first_name, last_name, degrees, country, center, group_type: 1, affiliations: [aff], coi, coi_statement: "",
      emails: `${first_name}@example.org`.toLowerCase(), interests: coi === "some" ? [{ entity: "Acme Medical", category: 4, recipient: "me", comment: "" }] : [],
    }, { source: "admin", verified: false }));
    const [{ id }] = await q<{ id: string }>("insert into studies (token, title, collective, mail_subject, mail_body) values ('demo-demo-demo-demo','Étude de démonstration','DEMO',$1,$2) returning id", [MAIL_SUBJECT, MAIL_BODY], t);
    for (const [i, a] of ids.entries()) await q("insert into study_authors (study_id, author_id, position) values ($1,$2,$3)", [id, a, i], t);
  });
  console.log(`${people.length} fiches inventées et 1 étude créées dans data/test.`);
}
await (await getDb()).close();
export {};
