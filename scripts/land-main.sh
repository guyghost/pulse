#!/usr/bin/env bash
# land-main.sh - serialized local landing queue onto origin/main.
#
# Sequence: clean working tree -> git fetch origin main -> git rebase origin/main
# -> pnpm ci:check (includes check:bundle-budget) -> git push origin HEAD:main.
# The push is strictly fast-forward: never --force, never --no-verify.
#
# Usage: pnpm land:main [--dry-run]
#   --dry-run  run every step except the final push.
#
# A lock serializes concurrent landings from the same repository: flock when
# available, otherwise an atomic mkdir lock directory.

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

LOCK_DIR="$(git rev-parse --git-common-dir)/land-main.lock.d"
if command -v flock >/dev/null 2>&1; then
  LOCK_FILE="$(git rev-parse --git-common-dir)/land-main.lock"
  exec 9>"$LOCK_FILE"
  flock -w 1800 9 || fail "un autre atterrissage est en cours (verrou $LOCK_FILE)."
else
  waited=0
  until mkdir "$LOCK_DIR" 2>/dev/null; do
    # Drop a lock left behind by a dead process.
    owner="$(cat "$LOCK_DIR/pid" 2>/dev/null || true)"
    if [ -n "$owner" ] && ! kill -0 "$owner" 2>/dev/null; then
      rm -rf "$LOCK_DIR"
      continue
    fi
    if [ "$waited" -ge 1800 ]; then
      fail "un autre atterrissage est en cours (verrou $LOCK_DIR)."
    fi
    sleep 2
    waited=$((waited + 2))
  done
  echo $$ >"$LOCK_DIR/pid"
  trap 'rm -rf "$LOCK_DIR"' EXIT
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
