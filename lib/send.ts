import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import nodemailer from "nodemailer";
import { online } from "./db.ts";

export type Mail = { to: string[]; subject: string; text: string; html: string; attachments?: { filename: string; content: Buffer }[] };
export type Sent = Omit<Mail, "attachments"> & { at: string; files?: string[] };

/** L'adresse Gmail du site et son « mot de passe d'application » ne vivent que dans Vercel. */
const account = () => ({ user: process.env.GMAIL_USER?.trim() ?? "", pass: (process.env.GMAIL_APP_PASSWORD ?? "").replace(/\s/g, "") });
export const mailState = (): "gmail" | "essai" | "absent" => (account().user && account().pass ? "gmail" : online() ? "absent" : "essai");
export const mailFrom = () => account().user;

/** Sur un ordinateur, rien ne part : les emails sont rangés ici et affichés sur /emails-essai. */
const box = () => path.join(/* turbopackIgnore: true */ process.cwd(), process.env.DATA_DIR ?? "data", "emails-essai.json");
export const testMails = async (): Promise<Sent[]> => JSON.parse(await readFile(box(), "utf8").catch(() => "[]"));

export async function sendMail(mail: Mail): Promise<boolean> {
  try {
    const state = mailState();
    if (state === "absent") throw new Error("Envoi des emails non réglé");
    if (state === "essai") {
      const { attachments, ...rest } = mail;
      const all = [{ ...rest, files: attachments?.map((a) => a.filename), at: new Date().toISOString() }, ...(await testMails())].slice(0, 30);
      await mkdir(path.dirname(box()), { recursive: true });
      await writeFile(box(), JSON.stringify(all));
      return true;
    }
    const gmail = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: account(), connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 12000 });
    await gmail.sendMail({ from: { name: "Author-matic", address: account().user }, ...mail });
    return true;
  } catch (e) {
    console.error("Email non envoyé :", e instanceof Error ? e.message : e);
    return false;
  }
}
