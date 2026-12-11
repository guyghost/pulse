import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

// TailwindCSS 4 is CSS-first: the theme lives in CSS `@theme` blocks
// (packages/design/theme.css). A tailwind.config.* file would silently bring
// back the v3 config model, so no workspace package may ship one.
const repoRoot = resolve(process.cwd(), '..', '..');
const workspaceDirs = ['apps', 'packages'].flatMap((group) => {
  const groupDir = resolve(repoRoot, group);
  return readdirSync(groupDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .map((entry) => resolve(groupDir, entry.name));
});
const configExtensions = ['js', 'cjs', 'mjs', 'ts', 'cts', 'mts'];

describe('TailwindCSS 4 CSS-first configuration', () => {
  it('keeps every workspace package free of tailwind.config.* files', () => {
    const offenders = workspaceDirs.flatMap((dir) =>
      configExtensions
        .filter((ext) => existsSync(resolve(dir, `tailwind.config.${ext}`)))
        .map((ext) => `${dir.slice(repoRoot.length + 1)}/tailwind.config.${ext}`)
    );

    expect(offenders).toEqual([]);
  });
});
