import { LANGS, type Lang } from "./langs.ts";

export const MAIL_SUBJECT = "{collectif}: co-authorship confirmation";
export const MAIL_BODY = `Dear friends and colleagues,

Please find attached a new manuscript entitled “{titre}”, arising from the {collectif} collaboration.

Please open the link below and type your name. You will then receive, by email, a personal link to your own profile, to:
- Confirm that you agree to be a co-author on this manuscript
- Check your credentials and affiliation(s)
- Complete your ICMJE disclosure (the form is generated for you)

{lien}

It takes about two minutes. We would like to thank you once again for your invaluable contribution to {collectif}.

With best regards.`;

export const fillMail = (s: string, v: { titre: string; collectif: string; lien: string }, lang: Lang = "en") =>
  // Hors de l'anglais, une étude sans groupe donne « notre collaboration », sans nom.
  (v.collectif || lang === "en" ? s : s.replace(/ ?\(?\{collectif\}\)?/g, "")).replaceAll("{titre}", v.titre).replaceAll("{collectif}", v.collectif || "our").replaceAll("{lien}", v.lien);

export const maskEmail = (e: string) => e.replace(/^(.)[^@]*/, "$1•••");
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** Email envoyé à l'auteur quand il choisit son nom, dans la langue de son pays. */
export function linkMail(v: { first: string; last: string; rank: string; title: string; collective: string; link: string; days: number }, lang: Lang = "en") {
  const t = LANGS[lang].link, hello = t.hello(v), ask = v.title ? t.study(v.title) : t.profile, end = [t.days(v.days), t.ignore];
  return {
    subject: v.title ? t.subject(v.collective) : t.subjectProfile,
    text: [hello, ask, v.link, ...end].join("\n\n"),
    html: `<div lang="${lang}" style="font:16px/1.5 Arial,sans-serif;color:#1b2433;max-width:560px"><p>${esc(hello)}</p><p>${esc(ask)}</p><p style="margin:24px 0"><a href="${esc(v.link)}" style="background:#2447c4;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold;display:inline-block">${esc(t.open)}</a></p><p style="color:#5a6577;font-size:14px">${end.map(esc).join("<br>")}</p></div>`,
  };
}
