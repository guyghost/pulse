import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  HARD_LIMIT_BYTES,
  RETURN_TARGET_BYTES,
  evaluateBudget,
  measureDistBytes,
  // @ts-expect-error -- script racine en JavaScript sans déclarations de types
} from '../../../../../scripts/check-extension-bundle-budget.mjs';

const SCRIPT = resolve(__dirname, '../../../../../scripts/check-extension-bundle-budget.mjs');

let dir: string;

function writeSized(path: string, bytes: number) {
  mkdirSync(resolve(path, '..'), { recursive: true });
  writeFileSync(path, Buffer.alloc(bytes, 1));
}

function run(target: string) {
  return spawnSync(process.execPath, [SCRIPT, target], { encoding: 'utf8' });
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'pulse-bundle-budget-'));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('check-extension-bundle-budget', () => {
  it('fixe le plafond dur à 1,90 Mio et la cible de retour à 1,60 Mio', () => {
    expect(HARD_LIMIT_BYTES).toBe(1_992_294);
    expect(RETURN_TARGET_BYTES).toBe(1_677_721);
  });

  it('additionne les fichiers récursivement en ignorant les sourcemaps *.map', () => {
    writeSized(join(dir, 'manifest.json'), 100);
    writeSized(join(dir, 'assets', 'app.js'), 250);
    writeSized(join(dir, 'assets', 'nested', 'chunk.js'), 50);
    writeSized(join(dir, 'assets', 'app.js.map'), 10_000);
    expect(measureDistBytes(dir)).toEqual({ total: 400, files: 3 });
  });

  it("calcule la marge au plafond dur et l'écart à la cible de retour", () => {
    const result = evaluateBudget(1_878_271);
    expect(result.overBudget).toBe(false);
    expect(result.marginToHardLimit).toBe(114_023);
    expect(result.deltaToReturnTarget).toBe(200_550);
  });

  it('accepte un total exactement égal au plafond dur', () => {
    expect(evaluateBudget(HARD_LIMIT_BYTES).overBudget).toBe(false);
    writeSized(join(dir, 'bundle.js'), HARD_LIMIT_BYTES);
    const result = run(dir);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('1 992 294 octets');
  });

  it("bloque dès que le total dépasse le plafond dur d'un octet", () => {
    expect(evaluateBudget(HARD_LIMIT_BYTES + 1).overBudget).toBe(true);
    writeSized(join(dir, 'bundle.js'), HARD_LIMIT_BYTES + 1);
    const result = run(dir);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('FAIL');
    expect(result.stderr).toContain('dépassement du plafond dur de 1 octets');
  });

  it("affiche la taille courante, le plafond dur et l'écart à 1,60 Mio", () => {
    writeSized(join(dir, 'bundle.js'), 1_000);
    const result = run(dir);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('Taille courante');
    expect(result.stdout).toContain('Plafond dur');
    expect(result.stdout).toContain('1,90 Mio');
    expect(result.stdout).toContain('Cible de retour');
    expect(result.stdout).toContain('1,60 Mio');
  });

  it('échoue si le dossier de build est absent ou vide', () => {
    expect(run(join(dir, 'absent')).status).toBe(1);
    expect(run(dir).status).toBe(1);
  });
});
