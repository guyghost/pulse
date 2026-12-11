#!/usr/bin/env node
/**
 * commit-msg hook: validate the commit subject as a Conventional Commit.
 *
 * Format: <type>(<scope>)?: <description> — e.g. `feat(connector): add LeHibou scraper`.
 * Commits written by git itself (merge, revert, rebase helpers) are skipped.
 * A missing argument, an unreadable file or an empty subject fails the gate
 * loudly: a commit gate must never pass by accident.
 *
 * Usage (from the "commit-msg" hook): node scripts/check-commit-msg.mjs <message-file>
 * The hook entry in package.json forwards "$1" explicitly — simple-git-hooks
 * does not add hook arguments on its own.
 */

import { readFileSync } from 'node:fs';

const TYPES = [
  'feat',
  'fix',
  'refactor',
  'test',
  'docs',
  'chore',
  'perf',
  'build',
  'ci',
  'style',
  'revert',
];
const GENERATED_BY_GIT = /^(Merge |Revert |Reapply |fixup! |squash! |amend! )/;
const SUBJECT = new RegExp(`^(${TYPES.join('|')})(\\([^\\s()]+\\))?!?: \\S.*`);

const messageFile = process.argv[2];
if (!messageFile) {
  console.error('[commit-msg] FAIL: no message file argument received.');
  console.error('[commit-msg] The hook must forward it: node scripts/check-commit-msg.mjs "$1"');
  process.exit(1);
}

let subject;
try {
  subject = readFileSync(messageFile, 'utf8').split('\n')[0].trim();
} catch (error) {
  console.error(`[commit-msg] FAIL: cannot read the commit message file "${messageFile}".`);
  console.error(`[commit-msg] ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}

if (!subject) {
  console.error('[commit-msg] FAIL: empty commit subject.');
  process.exit(1);
}

if (GENERATED_BY_GIT.test(subject)) {
  process.exit(0);
}

if (!SUBJECT.test(subject)) {
  console.error(`[commit-msg] Invalid commit subject: "${subject}"`);
  console.error('[commit-msg] Expected Conventional Commits: <type>(<scope>)?: <description>');
  console.error(`[commit-msg] Types: ${TYPES.join(', ')}`);
  process.exit(1);
}
