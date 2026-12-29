import { getSetting } from "@/lib/repo.ts";
import { baseUrl, portalToken } from "@/lib/portal.ts";
import { listAdmins, requireAdmin } from "@/lib/auth.ts";
import { fmtDate } from "@/lib/dates.ts";
import { mailFrom, mailState } from "@/lib/send.ts";
import { listBackups } from "@/lib/backup.ts";
import { Backups } from "@/components/Backups.tsx";
import { Settings } from "@/components/Settings.tsx";
export const metadata = { title: "Réglages" };
export default async function Page() {
  const [me, all, url, base, token, backups, copy] = await Promise.all([requireAdmin(), listAdmins(), getSetting("public_url"), baseUrl(), portalToken(), listBackups(), getSetting("backup_mail")]);
  const people = all.map((a) => ({ id: a.id, name: a.name, email: a.email, me: a.id === me.id,
    state: a.last_login ? `connexion le ${fmtDate(a.last_login)}` : a.invite_until && new Date(a.invite_until) > new Date() ? `invitation valable jusqu’au ${fmtDate(a.invite_until)}` : "invitation expirée" }));
  return <><div className="head"><h1>Réglages</h1></div><Settings url={url ?? ""} link={`${base}/p/${token}`} people={people} mail={{ state: mailState(), from: mailFrom() }}><Backups list={backups} mail={{ on: copy === "on", state: mailState(), to: mailFrom() }} /></Settings></>;
}
