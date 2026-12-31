import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  isConventionalSubject,
  // @ts-expect-error -- script racine en JavaScript sans déclarations de types
} from '../../../../../scripts/check-commit-msg.mjs';

const ROOT = resolve(__dirname, '../../../../..');
const SCRIPT = join(ROOT, 'scripts/check-commit-msg.mjs');

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'pulse-commit-msg-'));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function runHook(message: string) {
  const file = join(dir, 'COMMIT_EDITMSG');
  writeFileSync(file, message);
  return spawnSync(process.execPath, [SCRIPT, file], { encoding: 'utf8' });
}

function git(args: string[], cwd = dir) {
  const result = spawnSync(
    'git',
    ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args],
    { cwd, encoding: 'utf8' }
  );
  if (result.status !== 0) {
    throw new Error(result.stderr);
  }
  return result.stdout.trim();
}

describe('check-commit-msg (hook)', () => {
  it('accepte les sujets Conventional Commits', () => {
    expect(runHook('feat(connector): add LeHibou scraper\n').status).toBe(0);
    expect(runHook('fix: correct typo\n').status).toBe(0);
    expect(runHook('ci(poteto): add landing gates\n\nBody\n').status).toBe(0);
  });

  it('rejette les titres de squash hors format « 0.2.6 — ... »', () => {
    for (const subject of [
      '0.2.6 — logo Onde de Verre (extension, landing, dashboard) (#489)',
      '0.2.6 — modèle du panneau (lot 0) (#483)',
      'Update README',
      'feature(x): unknown type',
      'feat:',
    ]) {
      const result = runHook(`${subject}\n`);
      expect(result.status, subject).toBe(1);
      expect(result.stderr).toContain('Invalid commit subject');
    }
  });

  it('laisse passer les sujets générés par git (merge, revert)', () => {
    expect(runHook('Merge pull request #480 from guyghost/dependabot\n').status).toBe(0);
  });

  it('échoue sans argument ou sur un message vide', () => {
    expect(spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8' }).status).toBe(1);
    expect(runHook('\n').status).toBe(1);
  });

  it('est branché dans simple-git-hooks avec l\'argument "$1"', () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
    expect(pkg['simple-git-hooks']['commit-msg']).toBe('node scripts/check-commit-msg.mjs "$1"');
  });
});

describe('check-commit-msg --range (CI)', () => {
  it('rejette un commit hors format dans la plage et un titre de PR hors format', () => {
    git(['init', '-q', '-b', 'main']);
    git(['commit', '-q', '--allow-empty', '-m', 'chore: base']);
    const base = git(['rev-parse', 'HEAD']);
    git(['commit', '-q', '--allow-empty', '-m', 'feat(feed): add filter']);
    expect(
      spawnSync(process.execPath, [SCRIPT, '--range', `${base}..HEAD`], {
        cwd: dir,
        encoding: 'utf8',
      }).status
    ).toBe(0);

    git(['commit', '-q', '--allow-empty', '-m', '0.2.6 — liste dense (lot 2) (#485)']);
    const bad = spawnSync(process.execPath, [SCRIPT, '--range', `${base}..HEAD`], {
      cwd: dir,
      encoding: 'utf8',
    });
    expect(bad.status).toBe(1);
    expect(bad.stderr).toContain('0.2.6 — liste dense (lot 2) (#485)');

    git(['reset', '-q', '--hard', 'HEAD~1']);
    const badTitle = spawnSync(
      process.execPath,
      [SCRIPT, '--range', `${base}..HEAD`, '--pr-title', '0.2.6 — modèle du panneau (lot 0)'],
      { cwd: dir, encoding: 'utf8' }
    );
    expect(badTitle.status).toBe(1);
    expect(badTitle.stderr).toContain('Invalid pull request title');

    const goodTitle = spawnSync(
      process.execPath,
      [SCRIPT, '--range', `${base}..HEAD`, '--pr-title', 'feat(feed): add filter (#500)'],
      { cwd: dir, encoding: 'utf8' }
    );
    expect(goodTitle.status).toBe(0);

    const generatedPrefixTitle = spawnSync(
      process.execPath,
      [SCRIPT, '--range', `${base}..HEAD`, '--pr-title', 'Revert the feed filter (#501)'],
      { cwd: dir, encoding: 'utf8' }
    );
    expect(generatedPrefixTitle.status).toBe(1);
    expect(generatedPrefixTitle.stderr).toContain('Invalid pull request title');
  });

  it('ignore les commits de merge', () => {
    git(['init', '-q', '-b', 'main']);
    git(['commit', '-q', '--allow-empty', '-m', 'chore: base']);
    const base = git(['rev-parse', 'HEAD']);
    git(['checkout', '-q', '-b', 'topic']);
    git(['commit', '-q', '--allow-empty', '-m', 'feat: topic']);
    git(['checkout', '-q', 'main']);
    git(['commit', '-q', '--allow-empty', '-m', 'fix: main']);
    git(['merge', '-q', '--no-ff', '-m', 'Merge branch topic into main', 'topic']);
    const result = spawnSync(process.execPath, [SCRIPT, '--range', `${base}..HEAD`], {
      cwd: dir,
      encoding: 'utf8',
    });
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('2 commit subject(s)');
  });

  it('échoue sur une plage invalide', () => {
    expect(spawnSync(process.execPath, [SCRIPT, '--range'], { encoding: 'utf8' }).status).toBe(1);
    expect(
      spawnSync(process.execPath, [SCRIPT, '--range', 'nope..HEAD'], { cwd: dir, encoding: 'utf8' })
        .status
    ).toBe(1);
  });

  it('partage la même règle que le hook', () => {
    expect(isConventionalSubject('perf(extension): shrink bundle')).toBe(true);
    expect(isConventionalSubject('0.2.6 — logo')).toBe(false);
  });
});
