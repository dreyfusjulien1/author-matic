import Link from "next/link";
import { requireAdmin } from "@/lib/auth.ts";
import { logout } from "@/app/actions.ts";
import { Nav } from "@/components/Nav.tsx";

export const dynamic = "force-dynamic";
export default async function Admin({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return <>
    <header className="top"><div>
      <Link href="/" className="brand" aria-label="Author-matic, accueil">Author<sup>matic</sup></Link>
      <Nav />
      <form action={logout}><button className="btn ghost s">Déconnexion</button></form>
    </div></header>
    <main className="page">{children}</main>
  </>;
}
