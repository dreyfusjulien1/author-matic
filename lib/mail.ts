export const MAIL_SUBJECT = "{collectif}: co-authorship confirmation";
export const MAIL_BODY = `Dear friends and colleagues,

Please find attached a new manuscript entitled “{titre}”, arising from the {collectif} collaboration.

Please use the link below to:
- Confirm that you agree to be a co-author on this manuscript
- Check your credentials and affiliation(s)
- Complete your ICMJE disclosure (the form is generated for you)

{lien}

It takes about two minutes. We would like to thank you once again for your invaluable contribution to {collectif}.

With best regards.`;

export const fillMail = (s: string, v: { titre: string; collectif: string; lien: string }) =>
  s.replaceAll("{titre}", v.titre).replaceAll("{collectif}", v.collectif || "our").replaceAll("{lien}", v.lien);
