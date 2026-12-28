"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
const ITEMS = [["/", "Tableau de bord"], ["/collaborateurs", "Collaborateurs"], ["/etudes", "Études"], ["/reglages", "Réglages"]];
export function Nav() {
  const path = usePathname();
  return <nav className="nav" aria-label="Navigation principale">{ITEMS.map(([href, label]) =>
    <Link key={href} href={href} aria-current={(href === "/" ? path === "/" : path.startsWith(href)) ? "page" : undefined}>{label}</Link>)}</nav>;
}
