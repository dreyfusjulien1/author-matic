// Serveur d'essai sur une copie jetable (data/test), sans toucher aux vraies données, ni ici ni en ligne.
import { spawn } from "node:child_process";
spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "-H", "localhost", "-p", "3211"], { stdio: "inherit", env: { ...process.env, DATABASE_URL: "", DATA_DIR: "data/test", NEXT_DIST: ".next-test" } });
