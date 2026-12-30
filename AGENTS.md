# AGENTS.md — MissionPulse

Extension Chrome MV3 (Svelte 5 runes, TailwindCSS 4, TypeScript strict) dans un monorepo pnpm + Turborepo. Elle agrège les missions de plateformes freelance via les sessions navigateur existantes et les présente dans un feed scoré, 100 % local-first.

## Vérifier

```bash
pnpm --filter @pulse/extension lint      # aussi : typecheck, test ; pnpm ci:check avant de pousser
pnpm --filter @pulse/extension exec vitest run tests/unit/scoring/relevance.test.ts   # un seul test
pnpm --filter @pulse/extension dev       # http://localhost:5176/src/sidepanel/index.html — chrome.* stubé, Ctrl+Shift+D = Dev Panel
```

## Règles que les checks ne voient pas

L'architecture (core pur, shell pour les I/O, runes Svelte uniquement, side panel → bridge typé) est imposée par ESLint, le compilateur Svelte et `tsc` : un message d'erreur du lint est une règle, pas un obstacle. Le pourquoi des choix d'architecture est dans `docs/adr/`. Reste au jugement :

- **Logique métier** : jamais dans un composant UI — dans `apps/extension/src/lib/core/` (pur) ou dans un module d'état `src/lib/state/*.svelte.ts`.
- **Workflow à états multiples** : le modéliser explicitement (machine d'état) avant de coder. Un LLM produit des signaux, il ne décide jamais d'une transition ; un appel IA passe par `src/lib/shell/ai/` et son cache.
- **Produit** : pas de backend, pas de credentials stockés — uniquement les sessions navigateur existantes.
- **Langues** : code, commentaires et commits en anglais ; documentation `.md` vivante en français ; copy UI en français. Les archives (plans datés, rapports) gardent leur langue d'origine.
- **Tests** : la logique pure se teste avec des données pures, sans mocks.
- **Git** : branche courte depuis `main`, PR obligatoire, Conventional Commits avec scope (`feat(connector): …`).
- **Atterrissage** : `pnpm land:main` (rebase sur `origin/main`, `pnpm ci:check`, push fast-forward ; `--dry-run` sans push).
- **Poids** : `pnpm check:bundle-budget` bloque `apps/extension/dist` au-dessus de 1,90 Mio (cible 1,60 Mio) ; il fait partie de `pnpm ci:check`.
