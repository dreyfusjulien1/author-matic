import type { Metadata } from "next";
import { findInvite } from "@/lib/auth.ts";
import { InviteForm } from "@/components/LoginForm.tsx";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Votre accès", referrer: "no-referrer" };
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params, a = await findInvite(token);
  return <main className="login">{a ? <InviteForm token={token} name={a.name} email={a.email} />
    : <div className="shut"><div className="brand">Author<sup>matic</sup></div><p>Ce lien a expiré ou a déjà servi.</p><p className="muted">Demandez-en un nouveau à l’autre administrateur.</p></div>}</main>;
}
