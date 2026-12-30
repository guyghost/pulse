#!/usr/bin/env bash
# land-main.sh — file d'atterrissage locale sérialisée vers origin/main.
#
# Séquence : working tree propre → git fetch origin main → git rebase origin/main
# → pnpm ci:check (inclut check:bundle-budget) → git push origin HEAD:main.
# Le push est strictement fast-forward : jamais de --force, jamais de --no-verify.
#
# Usage : pnpm land:main [--dry-run]
#   --dry-run  exécute toutes les étapes sauf le push final.
#
# Un verrou (flock) sérialise les atterrissages concurrents depuis le même dépôt.

set -euo pipefail

DRY_RUN=0
for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY_RUN=1 ;;
    -h | --help)
      sed -n '2,12p' "$0"
      exit 0
      ;;
    *)
      echo "[land-main] FAIL : argument inconnu « $arg » (seul --dry-run est accepté)." >&2
      exit 2
      ;;
  esac
done

step() { echo "[land-main] $*"; }
fail() {
  echo "[land-main] FAIL : $*" >&2
  exit 1
}

ROOT="$(git rev-parse --show-toplevel)" || fail "pas dans un dépôt git."
cd "$ROOT"

if command -v flock >/dev/null 2>&1; then
  LOCK_FILE="$(git rev-parse --git-common-dir)/land-main.lock"
  exec 9>"$LOCK_FILE"
  flock -w 1800 9 || fail "un autre atterrissage est en cours (verrou $LOCK_FILE)."
fi

if [ -n "$(git status --porcelain --untracked-files=all)" ]; then
  git status --short --untracked-files=all >&2
  fail "working tree sale : committe ou range les modifications avant d'atterrir."
fi

if [ -d "$(git rev-parse --git-path rebase-merge)" ] || [ -d "$(git rev-parse --git-path rebase-apply)" ]; then
  fail "un rebase est déjà en cours."
fi

BRANCH="$(git symbolic-ref --quiet --short HEAD)" || fail "HEAD détaché : place-toi sur une branche."
step "Branche : $BRANCH ($(git rev-parse --short HEAD))"

step "git fetch origin main"
git fetch origin main

step "git rebase origin/main"
if ! git rebase origin/main; then
  git rebase --abort || true
  fail "rebase sur origin/main en conflit : rebase annulé, résous les conflits puis relance."
fi

step "pnpm ci:check"
pnpm ci:check || fail "pnpm ci:check a échoué : rien n'est poussé."

if [ -n "$(git status --porcelain --untracked-files=all)" ]; then
  git status --short --untracked-files=all >&2
  fail "pnpm ci:check a modifié le working tree : rien n'est poussé."
fi

if ! git merge-base --is-ancestor origin/main HEAD; then
  fail "HEAD n'est pas un descendant de origin/main : push non fast-forward refusé."
fi

if [ "$DRY_RUN" = "1" ]; then
  step "DRY-RUN : push omis. HEAD $(git rev-parse --short HEAD) est prêt pour origin/main ($(git rev-parse --short origin/main))."
  exit 0
fi

step "git push origin HEAD:main"
git push origin HEAD:main
step "OK : origin/main est à $(git rev-parse --short HEAD)."
