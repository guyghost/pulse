# Instructions Copilot — MissionPulse

Les règles du dépôt vivent dans [`AGENTS.md`](../AGENTS.md) (commandes de vérification, architecture, langues, conventions Git) : lis-le d'abord. L'architecture (core pur / shell d'I/O, runes Svelte 5 uniquement, side panel → bridge typé) est imposée par ESLint, le compilateur Svelte et `tsc` — un message du lint est une règle, pas un obstacle.

Spécificité Copilot : pour un changement UI, lancer `pnpm dev` puis vérifier visuellement dans le serveur MCP Playwright (`.mcp.json`), à l'URL du side panel indiquée dans `AGENTS.md`.
