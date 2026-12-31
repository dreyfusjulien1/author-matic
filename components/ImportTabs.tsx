"use client";
import { useState } from "react";
import { Import, type StudyOption } from "./Import.tsx";
import { ImportGuide } from "./ImportGuide.tsx";

/** L'import reste en place derrière le tuto : un tableau en cours de vérification n'est pas perdu. */
export function ImportTabs({ guide, ...props }: { guide: boolean; studies: StudyOption[]; start: { kind: "none" | "new" | "old"; study: string } }) {
  const [tab, setTab] = useState(guide ? "guide" : "import");
  const go = (t: string) => { setTab(t); window.scrollTo({ top: 0 }); };
  return <><div className="tabs" role="tablist">{[["import", "Importer"], ["guide", "Tuto"]].map(([k, l]) => <button key={k} id={`onglet-${k}`} role="tab" aria-selected={tab === k} aria-controls={`volet-${k}`} onClick={() => go(k)}>{l}</button>)}</div>
    <div id="volet-import" role="tabpanel" aria-labelledby="onglet-import" hidden={tab !== "import"}><Import {...props} onHelp={() => go("guide")} /></div>
    {tab === "guide" && <div id="volet-guide" role="tabpanel" aria-labelledby="onglet-guide"><ImportGuide onStart={() => go("import")} /></div>}</>;
}
