import { centerList, companyList } from "@/lib/entries.ts";
import { AuthorEditor } from "@/components/AuthorEditor.tsx";
export const metadata = { title: "Nouveau collaborateur" };
export default async function Page() {
  return <><div className="head"><h1>Nouveau collaborateur</h1></div><div className="card" style={{ maxWidth: 860 }}><AuthorEditor id={null} companies={await companyList()} centers={await centerList()} initial={{
    title: "Dr", first_name: "", last_name: "", degrees: "MD", emails: "", country: "", center: "", group_type: null, affiliations: [], coi: "unknown", interests: [], coi_statement: "",
  }} /></div></>;
}
