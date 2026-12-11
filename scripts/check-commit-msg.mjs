#!/usr/bin/env node
/**
 * commit-msg hook: validate the commit subject as a Conventional Commit.
 *
 * Format: <type>(<scope>)?: <description> — e.g. `feat(connector): add LeHibou scraper`.
 * Commits written by git itself (merge, revert, rebase helpers) are skipped.
 *
 * Usage (from the "commit-msg" hook): node scripts/check-commit-msg.mjs <message-file>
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
const subject = messageFile ? readFileSync(messageFile, 'utf8').split('\n')[0].trim() : '';

if (subject && !GENERATED_BY_GIT.test(subject) && !SUBJECT.test(subject)) {
  console.error(`[commit-msg] Invalid commit subject: "${subject}"`);
  console.error('[commit-msg] Expected Conventional Commits: <type>(<scope>)?: <description>');
  console.error(`[commit-msg] Types: ${TYPES.join(', ')}`);
  process.exit(1);
}
