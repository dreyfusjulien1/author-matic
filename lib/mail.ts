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

export const fillMail = (s: string, v: { titre: string; collectif: string; lien: string }) =>
  s.replaceAll("{titre}", v.titre).replaceAll("{collectif}", v.collectif || "our").replaceAll("{lien}", v.lien);

export const maskEmail = (e: string) => e.replace(/^(.)[^@]*/, "$1•••");
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** Email en anglais, envoyé à l'auteur quand il choisit son nom. */
export function linkMail(v: { name: string; title: string; collective: string; link: string; days: number }) {
  const what = v.title ? `review your details and confirm your co-authorship of “${v.title}”` : "review and update your author profile";
  const hello = `Dear ${v.name},`, ask = `Please use your personal link to ${what}.`;
  const end = [`This link opens your own profile only and works for ${v.days} days. Please do not forward it.`, "If you did not ask for this email, you can ignore it."];
  return {
    subject: v.title ? `Your personal link${v.collective ? `: ${v.collective} manuscript` : " to a manuscript"}` : "Your personal link to your author profile",
    text: [hello, ask, v.link, ...end].join("\n\n"),
    html: `<div style="font:16px/1.5 Arial,sans-serif;color:#1b2433;max-width:560px"><p>${esc(hello)}</p><p>${esc(ask)}</p><p style="margin:24px 0"><a href="${esc(v.link)}" style="background:#2447c4;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold;display:inline-block">Open my profile</a></p><p style="color:#5a6577;font-size:14px">${end.map(esc).join("<br>")}</p></div>`,
  };
}
