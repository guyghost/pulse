#!/usr/bin/env node
/**
 * Budget de poids de l'extension (contrat `pulse-perf-design-v1`,
 * voir docs/metrique-perf-design.md).
 *
 * Mesure la taille sur disque, en octets, de tous les fichiers émis par le
 * build de production de l'extension dans apps/extension/dist, hors
 * sourcemaps `*.map`. Échoue (exit 1) si le total dépasse le plafond dur
 * ou si le dossier dist est absent ou vide : une gate ne doit jamais
 * passer par accident.
 *
 * Usage (depuis la racine du dépôt, après `pnpm build`) :
 *   pnpm check:bundle-budget
 *   node scripts/check-extension-bundle-budget.mjs [dossier-dist]
 */

import { readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const DEFAULT_DIST_DIR = 'apps/extension/dist';
/** Plafond dur : 1,90 Mio. Au-dessus, la gate bloque. */
export const HARD_LIMIT_BYTES = 1_992_294;
/** Cible de retour : 1,60 Mio. Indicative, ne bloque pas. */
export const RETURN_TARGET_BYTES = 1_677_721;
const MIB = 1024 * 1024;

/** Somme des tailles des fichiers sous `dir`, hors `*.map`. */
export function measureDistBytes(dir) {
  let total = 0;
  let files = 0;
  const walk = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const path = join(current, entry.name);
      if (entry.isDirectory()) {
        walk(path);
      } else if (entry.isFile() && !entry.name.endsWith('.map')) {
        total += statSync(path).size;
        files += 1;
      }
    }
  };
  walk(dir);
  return { total, files };
}

export function evaluateBudget(total) {
  return {
    total,
    hardLimit: HARD_LIMIT_BYTES,
    returnTarget: RETURN_TARGET_BYTES,
    marginToHardLimit: HARD_LIMIT_BYTES - total,
    deltaToReturnTarget: total - RETURN_TARGET_BYTES,
    overBudget: total > HARD_LIMIT_BYTES,
  };
}

const fmt = (bytes) => bytes.toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, ' ');
const mib = (bytes) => (bytes / MIB).toFixed(2).replace('.', ',');
const signed = (bytes) => `${bytes > 0 ? '+' : bytes < 0 ? '-' : ''}${fmt(Math.abs(bytes))}`;

export function formatReport(result, dir) {
  const lines = [
    `[bundle-budget] Dossier mesuré      : ${dir} (hors *.map)`,
    `[bundle-budget] Taille courante     : ${fmt(result.total)} octets (${mib(result.total)} Mio)`,
    `[bundle-budget] Plafond dur         : ${fmt(result.hardLimit)} octets (1,90 Mio) — marge ${signed(result.marginToHardLimit)} octets`,
    `[bundle-budget] Cible de retour     : ${fmt(result.returnTarget)} octets (1,60 Mio) — écart ${signed(result.deltaToReturnTarget)} octets`,
  ];
  lines.push(
    result.overBudget
      ? `[bundle-budget] FAIL : dépassement du plafond dur de ${fmt(result.total - result.hardLimit)} octets.`
      : '[bundle-budget] OK : sous le plafond dur.'
  );
  return lines.join('\n');
}

function main(argv) {
  const dir = resolve(argv[2] ?? DEFAULT_DIST_DIR);
  let measured;
  try {
    if (!statSync(dir).isDirectory()) throw new Error('not a directory');
    measured = measureDistBytes(dir);
  } catch (error) {
    console.error(`[bundle-budget] FAIL : dossier de build introuvable : ${dir}`);
    console.error("[bundle-budget] Lance d'abord `pnpm build`.");
    console.error(`[bundle-budget] ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  }
  if (measured.files === 0) {
    console.error(`[bundle-budget] FAIL : aucun fichier à mesurer dans ${dir}.`);
    return 1;
  }
  const result = evaluateBudget(measured.total);
  const report = formatReport(result, dir);
  if (result.overBudget) {
    console.error(report);
    return 1;
  }
  console.log(report);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exit(main(process.argv));
}
