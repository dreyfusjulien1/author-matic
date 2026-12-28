const DAY = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Paris" });
export const fmtDate = (d: string | null) => (d ? DAY.format(new Date(d)) : "Jamais");
