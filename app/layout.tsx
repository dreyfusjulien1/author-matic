import type { Metadata } from "next";
import { Instrument_Sans, Newsreader } from "next/font/google";
import "./globals.css";

const sans = Instrument_Sans({ subsets: ["latin", "latin-ext"], variable: "--sans" });
const serif = Newsreader({ subsets: ["latin", "latin-ext"], variable: "--serif", style: ["normal", "italic"], axes: ["opsz"] });

export const metadata: Metadata = { title: { default: "Author-matic", template: "%s · Author-matic" }, robots: { index: false, follow: false } };

export default function Root({ children }: { children: React.ReactNode }) {
  return <html lang="fr" className={`${sans.variable} ${serif.variable}`}><body>{children}</body></html>;
}
