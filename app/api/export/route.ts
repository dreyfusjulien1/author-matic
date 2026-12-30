import { isAdmin } from "@/lib/auth.ts";
import { getAuthors } from "@/lib/repo.ts";
import { buildExcel } from "@/lib/docs/excel.ts";
import { byLastName } from "@/lib/names.ts";
import { isRegistry } from "@/lib/registries.ts";

export async function POST(req: Request) {
  if (!(await isAdmin())) return new Response("Connexion requise", { status: 401 });
  const form = await req.formData(), only = form.get("registry");
  const ids = String(form.get("ids") ?? "").split(",").filter(Boolean);
  const pick = new Set(ids);
  const authors = (await getAuthors()).filter((a) => !pick.size || pick.has(a.id)).sort(byLastName);
  const day = new Date().toISOString().slice(0, 10).replaceAll("-", ".");
  return new Response(new Uint8Array(await buildExcel(authors.map((author) => ({ author })), false)), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="List of ${isRegistry(only) ? `${only} ` : ""}investigators ${day}.xlsx"`, "cache-control": "no-store",
    },
  });
}
