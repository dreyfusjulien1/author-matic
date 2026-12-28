import { redirect } from "next/navigation";
import { isAdmin, setupState } from "@/lib/auth.ts";
import { FirstAccount, LoginForm } from "@/components/LoginForm.tsx";
export const dynamic = "force-dynamic";
export const metadata = { title: "Connexion" };
export default async function Login() {
  if (await isAdmin()) redirect("/");
  const state = await setupState();
  return <main className="login">{state === "ready" ? <LoginForm /> : state === "closed"
    ? <div className="shut"><div className="brand">Author<sup>matic</sup></div><p className="muted">Le site est en cours d’installation.</p></div>
    : <FirstAccount legacy={state === "legacy"} />}</main>;
}
