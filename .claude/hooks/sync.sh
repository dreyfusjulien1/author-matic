#!/usr/bin/env bash
# Synchronisation Author-matic <-> GitHub, donc avec le site en ligne.
#   debut : récupère le travail de l'autre et donne à Claude le journal des modifications.
#   fin   : contrôle, enregistre et envoie ce qui a changé. Vercel republie alors le site.
# Sans dépôt GitHub relié, ce script ne fait rien.
set -u
cd "${CLAUDE_PROJECT_DIR:-$(dirname "$0")/../..}" || exit 0
git rev-parse --is-inside-work-tree >/dev/null 2>&1 || exit 0
git remote get-url origin >/dev/null 2>&1 || exit 0
log="$(mktemp)"; trap 'rm -f "$log"' EXIT
refus() { echo "$1" >&2; exit 2; }

if [ "${1:-}" = "debut" ]; then
  if git pull --rebase --autostash -q 2>"$log"; then echo "Dernières modifications récupérées."
  else echo "ATTENTION : récupération impossible. Préviens l'utilisateur et aide-le (git status). Détail : $(tr '\n' ' ' <"$log")"; fi
  echo "Tu travailles pour : $(git config user.name || echo inconnu). Dernières modifications :"
  git log -15 --date=format:'%d/%m/%Y %H:%M' --format='%ad | %an | %s' 2>/dev/null
  echo "Lis CLAUDE.md. Le site est EN LIGNE : ce qui passe les contrôles est publié à la fin de ta réponse."
  exit 0
fi
[ "${1:-}" = "fin" ] || exit 0
grep -q '"stop_hook_active"[[:space:]]*:[[:space:]]*true' && exit 0

# L'adresse de l'auteur est visible par tous dans un dépôt public.
case "$(git config user.email)" in *@users.noreply.github.com) ;; *) refus "Envoi suspendu : configure pour ce dossier l'adresse GitHub masquée de l'utilisateur (git config user.email …@users.noreply.github.com, visible dans GitHub > Settings > Emails)." ;; esac
git add -A
if ! git diff --cached --quiet; then
  # Le dépôt est public : aucun document, aucune donnée, aucune adresse email, aucun code d'accès.
  fichiers="$(git diff --cached --name-only --diff-filter=ACMR | grep -iE '(^|/)data/|(^|/)\.env|\.(docx?|dotx|xlsx?|csv|pdf|zip|dump|sql)$' | grep -vx 'templates/icmje.docx')"
  textes="$(git diff --cached -U0 --diff-filter=ACMR -- . ':!package-lock.json' | grep -E '^\+' | grep -vE '^\+\+\+ ' \
    | grep -oiE 'postgres(ql)?://[^ ]*:[^ ]*@|npg_[a-z0-9]{8,}|[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}' \
    | grep -viE '@(example\.(org|com)|b\.org|e\.com|anthropic\.com)$' | sort -u | head -5)"
  if [ -n "$fichiers$textes" ]; then
    git reset -q
    refus "Envoi BLOQUÉ, le dépôt est public. Fichiers interdits : ${fichiers:-aucun}. Emails ou codes d'accès : $(echo "${textes:-aucun}" | tr '\n' ' '). Retire-les ou demande à l'utilisateur, sans contourner ce contrôle."
  fi
  if ! { npm run -s typecheck && npm test --silent; } >"$log" 2>&1; then
    git reset -q
    refus "Envoi suspendu : le site ne passe pas ses contrôles. Corrige, puis termine. $(grep -E 'error|✖|not ok' "$log" | head -8 | tr '\n' ' ')"
  fi
  noms="$(git diff --cached --name-only | head -4 | paste -sd ',' -)"
  git commit -q -m "Auto : $(git diff --cached --name-only | wc -l | tr -d ' ') fichier(s), $noms" || refus "Enregistrement Git impossible."
fi
git rev-parse '@{u}' >/dev/null 2>&1 && [ -z "$(git log '@{u}..HEAD' --oneline)" ] && exit 0
git rev-parse '@{u}' >/dev/null 2>&1 && { git pull --rebase --autostash -q 2>"$log" || refus "Conflit avec une modification faite ailleurs. Résous-le avec l'utilisateur (git status). $(tr '\n' ' ' <"$log")"; }
git push -q -u origin HEAD 2>"$log" || refus "Envoi sur GitHub impossible : $(tr '\n' ' ' <"$log")"
echo '{"systemMessage": "Modifications envoyées. Le site en ligne se met à jour."}'
