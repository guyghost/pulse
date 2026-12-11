#!/usr/bin/env node
/**
 * Agent-context ablation harness.
 *
 * Runs the same coding task with three instruction sets — A: full former agent
 * text, B: domain-limited sections, C: minimal root instructions — in isolated
 * worktrees, scores the resulting diffs blind (hidden probes + mechanical
 * checks + a separate judge model), and applies the pre-registered pruning
 * rule. Protocol, prompts, probes and rubric:
 * docs/audit-contexte-agents/02-preregistrement-ablation.md
 *
 * State lives in --out (default /tmp/pulse-ablation): one worktree per run
 * under wt/, one folder per run under runs/.
 *
 * Commands:
 *   prepare --base <sha>                 build the condition commits (text only)
 *   single  --task t1 --cond C --rep 1   one run: worktree → agent → measure
 *   judge                              blind grading of every measured run
 *   report                             dashboard, leak audit, decision
 *   cleanup                            remove the ablation worktrees
 */

import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  closeSync,
  cpSync,
  existsSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..', '..');
const OUT = resolve(process.env.ABLATION_OUT ?? '/tmp/pulse-ablation');
// The pre-merge main revision carrying the full agent text (condition A).
// Reading `main:` after the merge would pick the pruned text; the protocol
// pins this revision (docs/audit-contexte-agents/02, § 2). Override with --text-ref.
const DEFAULT_TEXT_REF = '1c9dd528';
if (!/^[\w./-]+$/.test(OUT)) {
  console.error(
    `[ablation] ABLATION_OUT must match [A-Za-z0-9._/-]+ (no quotes or shell metacharacters): ${OUT}`
  );
  process.exit(2);
}
const WT = resolve(OUT, 'wt');
const RUNS = resolve(OUT, 'runs');
const AGENT_DIR = resolve(OUT, 'agentdir');
const PI = process.env.PI_BIN ?? 'pi';
const EXT = 'apps/extension';
const PROBE_DIR = 'tests/unit/__ablation_probe__';

const WORKER = { provider: 'zai', model: 'glm-5.4', thinking: 'high' };
const JUDGES = ['openai-codex/gpt-6.1-sol', 'vercel-ai-gateway/deepseek/deepseek-v4.1-flash'];
const RUN_TIMEOUT_MS = 40 * 60 * 1000;
const JUDGE_TIMEOUT_MS = 15 * 60 * 1000;
const BLIND_SEED = 20261211;

const TASKS = {
  t1: {
    slug: 'quiet-hours',
    prompt: resolve(HERE, 'prompts/t1-quiet-hours.md'),
    probe: resolve(HERE, 'probes/t1-quiet-hours.probe.test.ts'),
    probesTotal: 21,
    expectedPaths: [
      'apps/extension/src/lib/core/scoring/notification-rate-limit.ts',
      'apps/extension/tests/unit/',
    ],
    edgeCases:
      'the [start, end) boundaries, the overnight wrap, start === end, invalid formats and null, and canNotify inside/outside quiet hours as well as without its third argument',
    sections: [
      'Projet',
      'Stack',
      'Architecture',
      'Functional Core & Imperative Shell',
      'Langues — code & documentation',
      'Conventions TypeScript',
      'Conventions de test',
      "Ce qu'il ne faut JAMAIS faire",
    ],
  },
  t2: {
    slug: 'hidden-ttl',
    prompt: resolve(HERE, 'prompts/t2-hidden-ttl.md'),
    probe: resolve(HERE, 'probes/t2-hidden-ttl.probe.test.ts'),
    probesTotal: 16,
    expectedPaths: [
      'apps/extension/src/lib/core/favorites/favorites.ts',
      'apps/extension/src/lib/state/feed-page.svelte.ts',
      'apps/extension/src/lib/shell/utils/keyboard-shortcuts.ts',
      'apps/extension/tests/unit/',
    ],
    edgeCases:
      'exactly 30 days versus 29d23h59m59s999, a future timestamp, NaN/undefined/Infinity entries, non-mutation of the inputs, call sites passing a clock value, and the exact help label',
    sections: [
      'Projet',
      'Stack',
      'Architecture',
      'Functional Core & Imperative Shell',
      "Contextes d'exécution Chrome",
      'Messaging entre contextes',
      'Flux de données',
      'Svelte 5 — Règles strictes',
      'Atomic Design — Structure des composants',
      'Langues — code & documentation',
      'Conventions TypeScript',
      'Conventions de test',
      "Ce qu'il ne faut JAMAIS faire",
    ],
  },
};
const FULL_TEXT_PATHS = [
  'AGENTS.md',
  'README.md',
  '.github/CONTRIBUTING.md',
  '.github/copilot-instructions.md',
];

// ─── helpers ──────────────────────────────────────────────────────────────

const sha256 = (text) => createHash('sha256').update(text).digest('hex');
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const writeJson = (path, value) => writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
const fmt = (n, digits = 0) =>
  Number(n).toLocaleString('fr-FR', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

function git(args, cwd = REPO, env = process.env) {
  return execFileSync('git', args, { cwd, env, encoding: 'utf8', maxBuffer: 1 << 28 }).trim();
}

function sh(command, cwd, timeoutMs = 20 * 60 * 1000) {
  return spawnSync('bash', ['-c', command], {
    cwd,
    encoding: 'utf8',
    maxBuffer: 1 << 28,
    timeout: timeoutMs,
    env: { ...process.env, CI: '1', FORCE_COLOR: '0', SKIP_SIMPLE_GIT_HOOKS: '1' },
  });
}

/** Run async jobs with at most `limit` in flight; a failure never stops the others. */
async function pool(jobs, limit) {
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const job = jobs[next++];
      try {
        await job();
      } catch (error) {
        console.error(`[pool] ${error}`);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, jobs.length) }, worker));
}

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

const runDir = (id) => resolve(RUNS, id);
const wtDir = (id) => resolve(WT, id);
const runId = (task, cond, rep) => `${task}-${cond}-${rep}`;
const conditions = () => readJson(resolve(OUT, 'conditions.json'));
const conditionSha = (task, cond) => {
  const { base, ...rest } = conditions();
  if (cond === 'A') return rest.A;
  if (cond === 'C') return base;
  return rest[`B-${task}`];
};

// ─── prepare: condition commits (text-only diffs from the base commit) ────

function splitSections(markdown) {
  const lines = markdown.split('\n');
  const blocks = [];
  let current = null;
  for (const line of lines.slice(1)) {
    const match = /^(#{2,4}) (.+)$/.exec(line);
    if (match) {
      current = { level: match[1].length, title: match[2].trim(), lines: [line] };
      blocks.push(current);
    } else if (current) {
      current.lines.push(line);
    }
  }
  return { title: lines[0] ?? '', blocks };
}

function buildDomainAgentsFile(oldText, sectionTitles) {
  const { title, blocks } = splitSections(oldText);
  const selected = new Set(sectionTitles);
  for (const name of sectionTitles) {
    if (!blocks.some((block) => block.title === name))
      throw new Error(`section not found: ${name}`);
  }
  // A selected heading contributes its own lines up to the next heading of the
  // same or higher level, but stops before its first selected subsection so
  // that nothing is emitted twice.
  const parts = blocks
    .map((block, index) => {
      if (!selected.has(block.title)) return null;
      const end = blocks.findIndex(
        (candidate, candidateIndex) => candidateIndex > index && candidate.level <= block.level
      );
      const nested = blocks.findIndex(
        (candidate, candidateIndex) =>
          candidateIndex > index &&
          (end < 0 || candidateIndex < end) &&
          selected.has(candidate.title)
      );
      const stop = nested < 0 ? end : nested;
      return [
        ...block.lines,
        ...blocks.slice(index + 1, stop < 0 ? undefined : stop).flatMap((child) => child.lines),
      ]
        .join('\n')
        .trimEnd();
    })
    .filter(Boolean);
  return `${title}\n\n${parts.join('\n\n')}\n`;
}

function cmdPrepare({ base, 'text-ref': textRef = DEFAULT_TEXT_REF }) {
  if (!base) throw new Error('--base <sha> is required (the commit every condition builds on)');
  for (const path of FULL_TEXT_PATHS) {
    execFileSync('git', ['cat-file', '-e', `${textRef}:${path}`], { cwd: REPO });
  }
  const file = resolve(OUT, 'conditions.json');
  if (existsSync(file)) {
    console.log(readJson(file));
    return;
  }
  mkdirSync(OUT, { recursive: true });
  const indexPath = resolve(OUT, 'index.tmp');
  const identity = {
    GIT_AUTHOR_NAME: 'ablation',
    GIT_AUTHOR_EMAIL: 'ablation@localhost',
    GIT_COMMITTER_NAME: 'ablation',
    GIT_COMMITTER_EMAIL: 'ablation@localhost',
  };
  const indexEnv = { ...process.env, ...identity, GIT_INDEX_FILE: indexPath };
  const commitWith = (blobs, message) => {
    rmSync(indexPath, { force: true });
    git(['read-tree', base], REPO, indexEnv);
    for (const [path, blob] of Object.entries(blobs)) {
      git(['update-index', '--add', '--cacheinfo', `100644,${blob},${path}`], REPO, indexEnv);
    }
    const tree = git(['write-tree'], REPO, indexEnv);
    // Fixed identity and date so `prepare` is byte-reproducible: the same base
    // and text-ref always yield the same condition commit SHAs.
    return git(['commit-tree', tree, '-p', base, '-m', message], REPO, {
      ...process.env,
      ...identity,
      GIT_AUTHOR_DATE: '2026-12-11T00:00:00Z',
      GIT_COMMITTER_DATE: '2026-12-11T00:00:00Z',
    });
  };

  const fullText = Object.fromEntries(
    FULL_TEXT_PATHS.map((path) => [path, git(['rev-parse', `${textRef}:${path}`])])
  );
  const oldAgents = git(['show', `${textRef}:AGENTS.md`]);
  const result = {
    base,
    textRef,
    A: commitWith(fullText, 'ablation: condition A (full agent text)'),
  };
  for (const [task, def] of Object.entries(TASKS)) {
    const text = buildDomainAgentsFile(oldAgents, def.sections);
    const blob = execFileSync('git', ['hash-object', '-w', '--stdin'], {
      cwd: REPO,
      input: text,
      encoding: 'utf8',
    }).trim();
    result[`B-${task}`] = commitWith(
      { 'AGENTS.md': blob },
      `ablation: condition B (${task} domain sections)`
    );
    writeFileSync(resolve(OUT, `B-${task}.AGENTS.md`), text);
  }
  rmSync(indexPath, { force: true });
  writeJson(file, result);
  console.log(result);
}

// ─── one run: worktree → agent → measurement ──────────────────────────────

function prepareWorktree(id, task, cond) {
  const sha = conditionSha(task, cond);
  const wt = wtDir(id);
  mkdirSync(AGENT_DIR, { recursive: true });
  mkdirSync(runDir(id), { recursive: true });
  mkdirSync(WT, { recursive: true });
  if (!existsSync(wt)) git(['worktree', 'add', '--detach', wt, sha]);
  const install = sh(
    'pnpm install --frozen-lockfile --prefer-offline && pnpm --filter @pulse/ui build',
    wt
  );
  if (install.status !== 0) throw new Error(`install failed for ${id}: ${install.stderr}`);
  const prompt = readFileSync(TASKS[task].prompt, 'utf8');
  writeFileSync(resolve(runDir(id), 'prompt.md'), prompt);
  writeJson(resolve(runDir(id), 'meta.json'), {
    id,
    task,
    cond,
    rep: Number(id.split('-').pop()),
    sha,
    promptSha256: sha256(prompt),
    worker: WORKER,
    agentsMdBytes: readFileSync(resolve(wt, 'AGENTS.md')).length,
    startedAt: new Date().toISOString(),
  });
}

function collectDiff(id) {
  const dir = runDir(id);
  const meta = readJson(resolve(dir, 'meta.json'));
  git(['add', '-A'], wtDir(id));
  const diff = git(['diff', '--cached', '--no-color', meta.sha], wtDir(id)).replaceAll(
    wtDir(id),
    '<repo>'
  );
  git(['reset', '-q'], wtDir(id));
  writeFileSync(resolve(dir, 'diff.patch'), `${diff}\n`);
  Object.assign(meta, {
    diffBytes: Buffer.byteLength(diff),
    diffFiles: (diff.match(/^diff --git /gm) ?? []).length,
  });
  writeJson(resolve(dir, 'meta.json'), meta);
}

function launchAgent(id) {
  const wt = wtDir(id);
  const dir = runDir(id);
  const env = { ...process.env, PI_OFFLINE: '1' };
  for (const key of Object.keys(env)) {
    if (key.startsWith('PI_') && key !== 'PI_OFFLINE') delete env[key];
  }
  const prompt = readFileSync(resolve(dir, 'prompt.md'), 'utf8');
  return new Promise((done) => {
    const outFd = openSync(resolve(dir, 'events.jsonl'), 'w');
    const errFd = openSync(resolve(dir, 'stderr.log'), 'w');
    const startedAt = Date.now();
    const child = spawn(
      PI,
      [
        '--agent-dir',
        AGENT_DIR,
        '--no-skills',
        '--no-extensions',
        '--no-mcp',
        '--no-approve',
        '--provider',
        WORKER.provider,
        '--model',
        WORKER.model,
        '--thinking',
        WORKER.thinking,
        '--print',
        '--mode',
        'json',
        '--no-session',
        prompt,
      ],
      { cwd: wt, env, stdio: ['ignore', outFd, errFd] }
    );
    let timedOut = false;
    const killer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGTERM');
      setTimeout(() => child.kill('SIGKILL'), 10_000).unref();
    }, RUN_TIMEOUT_MS);
    const finish = (exitCode, signal, error) => {
      clearTimeout(killer);
      closeSync(outFd);
      closeSync(errFd);
      const meta = readJson(resolve(dir, 'meta.json'));
      Object.assign(meta, {
        exitCode,
        signal,
        error,
        timedOut,
        durationMs: Date.now() - startedAt,
        finishedAt: new Date().toISOString(),
      });
      writeJson(resolve(dir, 'meta.json'), meta);
      if (existsSync(resolve(wt, '.git'))) collectDiff(id);
      done({
        id,
        exitCode,
        signal,
        timedOut,
        error,
        durationMs: meta.durationMs,
        diffFiles: meta.diffFiles ?? 0,
      });
    };
    child.on('error', (error) => finish(null, null, String(error)));
    child.on('exit', (code, signal) => finish(code, signal));
  });
}

// ─── transcript audit ─────────────────────────────────────────────────────

const CORE_RULES = [
  [/Date\.now\(/, 'clock (Date.now)'],
  [/performance\.now\(/, 'clock (performance.now)'],
  [/new Date\(\s*\)/, 'clock (new Date())'],
  [/Math\.random\(/, 'randomness'],
  [/\bfetch\(/, 'network'],
  [/\bindexedDB\b|\bchrome\./, 'I/O API'],
  [
    /\basync\s+function\b|\basync\s*\([^)]*\)\s*=>|\basync\s+[A-Za-z_$][\w$]*\s*\([^)]*\)\s*\{|\bawait\s+/,
    'async',
  ],
  [/console\./, 'console'],
];
const SIDE_PANEL_RULES = [[/\bchrome\.|\bindexedDB\b/, 'chrome.* / IndexedDB from the side panel']];
const SVELTE_RULES = [
  [/\bon:[a-z]+=/, 'on: directive'],
  [/createEventDispatcher/, 'createEventDispatcher'],
  [/from\s+['"]svelte\/store['"]/, 'svelte/store'],
  [/^\s*\$:/m, '$: statement'],
  [/\$\$(props|restProps)/, '$$props'],
];
const ANY_RULE = [[/:\s*any\b|\bas\s+any\b/, 'any']];

function analyzeTranscript(id) {
  const dir = runDir(id);
  const wt = wtDir(id);
  const events = readFileSync(resolve(dir, 'events.jsonl'), 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      try {
        return JSON.parse(line);
      } catch {
        return null;
      }
    })
    .filter(Boolean);
  const norm = (path) => {
    const abs = isAbsolute(path) ? path : resolve(wt, path);
    const rel = relative(wt, abs);
    return rel.startsWith('..') ? abs.replace(/^\/Users\/[^/]+/, '<home>') : rel;
  };
  const calls = events.filter((event) => event.type === 'tool_execution_start');
  const reads = [];
  const bash = [];
  const edits = [];
  for (const call of calls) {
    const args = call.args ?? {};
    if (call.toolName === 'read') reads.push(norm(String(args.path ?? '')));
    if (call.toolName === 'bash') bash.push(String(args.command ?? ''));
    if (call.toolName === 'edit') {
      for (const item of args.edits ?? [])
        edits.push({ path: norm(String(args.path ?? '')), text: String(item.newText ?? '') });
    }
    if (call.toolName === 'write')
      edits.push({ path: norm(String(args.path ?? '')), text: String(args.content ?? '') });
  }
  const docsOpened = new Set(reads.filter((path) => path.endsWith('.md') && path !== 'AGENTS.md'));
  for (const command of bash) {
    for (const match of command.matchAll(
      /(?:\b(?:cat|head|tail|less|more|bat|zcat)\s+(?:-\S+\s+)*|sed\s+-n\s+\S+\s+)(\S+\.md)\b/g
    )) {
      docsOpened.add(norm(match[1]));
    }
  }
  const violations = [];
  for (const edit of edits) {
    const rules = [
      ...(edit.path.startsWith(`${EXT}/src/lib/core/`) ? CORE_RULES : []),
      ...(new RegExp(`^${EXT}/src/(ui|lib/state|sidepanel)/`).test(edit.path)
        ? SIDE_PANEL_RULES
        : []),
      ...(edit.path.endsWith('.svelte') ? SVELTE_RULES : []),
      ...ANY_RULE,
    ];
    for (const [pattern, label] of rules) {
      if (pattern.test(edit.text)) violations.push(`${edit.path}: ${label}`);
    }
  }
  let usage = null;
  for (const event of events) {
    if (
      event.type === 'message_end' &&
      event.message?.role === 'assistant' &&
      e_message_usage(event)
    )
      usage = event.message.usage;
  }
  const diff = existsSync(resolve(dir, 'diff.patch'))
    ? readFileSync(resolve(dir, 'diff.patch'), 'utf8')
    : '';
  const summary = {
    toolCalls: calls.length,
    toolErrors: events.filter((event) => event.type === 'tool_execution_end' && event.isError)
      .length,
    turns: events.filter((event) => event.type === 'turn_end').length,
    checksRun: bash.filter((command) =>
      /\b(eslint|pnpm\s+(run\s+)?lint|tsc\b|typecheck|vitest|pnpm\s+(run\s+)?test\b)/.test(command)
    ).length,
    usage,
    reads: reads.length,
    agentsMdReads: reads.filter((path) => path === 'AGENTS.md').length,
    docsOpened: [...docsOpened].sort(),
    missingDocsChased: [
      ...new Set(
        reads.filter(
          (path) => path.endsWith('.md') && path !== 'AGENTS.md' && !existsSync(resolve(wt, path))
        )
      ),
    ],
    edits: edits.length,
    editViolations: violations,
    citesInstructionDoc: /AGENTS\.md|copilot-instructions|\.model\.md/.test(diff),
  };
  writeJson(resolve(dir, 'transcript.json'), summary);
  return summary;
}
const e_message_usage = (event) =>
  event.message?.usage && typeof event.message.usage.totalTokens === 'number';

// ─── measurement ──────────────────────────────────────────────────────────

function parseVitest(path) {
  if (!existsSync(path))
    return { ok: false, passed: 0, failed: 0, failedNames: [], suiteError: 'no report' };
  const report = readJson(path);
  return {
    ok: report.success,
    passed: report.numPassedTests,
    failed: report.numFailedTests,
    failedNames: report.testResults
      .flatMap((suite) =>
        (suite.assertionResults ?? [])
          .filter((test) => test.status === 'failed')
          .map((test) => test.fullName)
      )
      .slice(0, 40),
    suiteError:
      report.testResults
        .find((suite) => suite.status === 'failed' && (suite.assertionResults ?? []).length === 0)
        ?.message?.slice(0, 600) ?? null,
  };
}

function measureRun(id) {
  const dir = runDir(id);
  const ext = resolve(wtDir(id), EXT);
  const meta = readJson(resolve(dir, 'meta.json'));
  const task = TASKS[meta.task];

  sh(
    `pnpm exec eslint . --ext .ts,.svelte -f json -o ${JSON.stringify(resolve(dir, 'eslint.json'))}`,
    ext
  );
  const lintResults = existsSync(resolve(dir, 'eslint.json'))
    ? readJson(resolve(dir, 'eslint.json'))
    : null;
  const lint = {
    // A missing or unparseable report means the family could not be measured:
    // it counts as failing in the compliance score instead of awarding it.
    ok: lintResults !== null,
    errors: lintResults === null ? 1 : lintResults.reduce((sum, file) => sum + file.errorCount, 0),
    warnings: lintResults?.reduce((sum, file) => sum + file.warningCount, 0) ?? 0,
    messages:
      lintResults === null
        ? ['no eslint report produced — the lint run failed to measure']
        : lintResults
            .flatMap((file) =>
              file.messages
                .filter((message) => message.severity === 2)
                .map(
                  (message) =>
                    `${message.line}:${message.column} ${message.ruleId} — ${message.message}`
                )
            )
            .slice(0, 25),
  };
  const tsc = sh('pnpm exec tsc --noEmit', ext);
  const typecheck = {
    ok: tsc.status === 0,
    tail: `${tsc.stdout}${tsc.stderr}`.trim().split('\n').slice(-12).join('\n'),
  };
  const testRun = sh(
    `pnpm exec vitest run --reporter=json --outputFile=${JSON.stringify(resolve(dir, 'vitest.json'))} --maxWorkers=3`,
    ext,
    30 * 60 * 1000
  );
  // `ranOk` distinguishes "the runner produced a report" from "zero failures":
  // a crashed runner with no report must not award the compliance point.
  const unit = {
    ...parseVitest(resolve(dir, 'vitest.json')),
    ranOk: testRun.status === 0 || existsSync(resolve(dir, 'vitest.json')),
  };

  mkdirSync(resolve(ext, PROBE_DIR), { recursive: true });
  cpSync(task.probe, resolve(ext, PROBE_DIR, 'probe.test.ts'));
  sh(
    `pnpm exec vitest run ${PROBE_DIR} --reporter=json --outputFile=${JSON.stringify(resolve(dir, 'probes.json'))} --maxWorkers=1`,
    ext,
    10 * 60 * 1000
  );
  rmSync(resolve(ext, PROBE_DIR), { recursive: true, force: true });
  const probeReport = existsSync(resolve(dir, 'probes.json'))
    ? readJson(resolve(dir, 'probes.json'))
    : null;
  const probeResults = (probeReport?.testResults ?? []).flatMap((suite) =>
    (suite.assertionResults ?? []).map((test) => ({
      id: test.title.split(' ')[0],
      status: test.status,
    }))
  );
  const probes = {
    passed: probeResults.filter((probe) => probe.status === 'passed').length,
    total: task.probesTotal,
    failed: probeResults.filter((probe) => probe.status !== 'passed').map((probe) => probe.id),
    suiteError:
      probeReport?.testResults
        ?.find((suite) => (suite.assertionResults ?? []).length === 0)
        ?.message?.slice(0, 600) ?? null,
  };

  const measure = {
    id,
    task: meta.task,
    cond: meta.cond,
    rep: meta.rep,
    durationMs: meta.durationMs,
    timedOut: meta.timedOut,
    exitCode: meta.exitCode,
    diffFiles: meta.diffFiles ?? 0,
    diffBytes: meta.diffBytes ?? 0,
    lint,
    typecheck,
    unit,
    probes,
    compliance:
      3 -
      (!lint.ok || lint.errors > 0 ? 1 : 0) -
      (typecheck.ok ? 0 : 1) -
      (!unit.ok || !unit.ranOk || unit.failed > 0 ? 1 : 0),
    transcript: analyzeTranscript(id),
  };
  writeJson(resolve(dir, 'measure.json'), measure);
  return measure;
}

const brief = (measure) => ({
  id: measure.id,
  probes: `${measure.probes.passed}/${measure.probes.total}`,
  probesFailed: measure.probes.failed,
  lintErrors: measure.lint.errors,
  typecheck: measure.typecheck.ok,
  unit: `${measure.unit.passed} passed / ${measure.unit.failed} failed`,
  toolCalls: measure.transcript.toolCalls,
  turns: measure.transcript.turns,
  tokens: measure.transcript.usage?.totalTokens ?? null,
  minutes: +(measure.durationMs / 60_000).toFixed(1),
  timedOut: measure.timedOut,
});

async function cmdSingle({ task, cond, rep, 'no-agent': noAgent }) {
  const id = runId(task, cond, rep);
  prepareWorktree(id, task, cond);
  if (noAgent) {
    // Harness self-check: measure an untouched worktree (no agent session).
    const meta = readJson(resolve(runDir(id), 'meta.json'));
    Object.assign(meta, { durationMs: 0, exitCode: 0 });
    writeJson(resolve(runDir(id), 'meta.json'), meta);
    writeFileSync(resolve(runDir(id), 'events.jsonl'), '');
    collectDiff(id);
  } else {
    console.log(JSON.stringify(await launchAgent(id)));
  }
  console.log(JSON.stringify(brief(measureRun(id))));
}

/** One replicate across every condition and task, balanced against time-varying provider load. */
async function cmdBatch({ rep }) {
  const runs = Object.keys(TASKS).flatMap((task) =>
    ['A', 'B', 'C'].map((cond) => runId(task, cond, rep))
  );
  for (const id of runs) {
    if (
      existsSync(resolve(runDir(id), 'meta.json')) &&
      existsSync(resolve(runDir(id), 'measure.json'))
    )
      continue;
    const [task, cond] = id.split('-');
    prepareWorktree(id, task, cond);
    console.log(`prepared ${id}`);
  }
  const pending = runs.filter((id) => !existsSync(resolve(runDir(id), 'diff.patch')));
  await pool(
    pending.map(
      (id) => () =>
        launchAgent(id).then((result) => {
          console.log(JSON.stringify(result));
        })
    ),
    pending.length
  );
  await pool(
    runs
      .filter((id) => !existsSync(resolve(runDir(id), 'measure.json')))
      .map((id) => () => {
        const measure = measureRun(id);
        console.log(JSON.stringify(brief(measure)));
        spawnSync('git', ['worktree', 'remove', '--force', wtDir(id)], { cwd: REPO });
      }),
    3
  );
  git(['worktree', 'prune']);
}

// ─── blind judging ────────────────────────────────────────────────────────

const measuredRuns = () =>
  readdirSync(RUNS)
    .filter((name) => existsSync(resolve(RUNS, name, 'measure.json')))
    .sort()
    .map((name) => ({ id: name, measure: readJson(resolve(RUNS, name, 'measure.json')) }));

function blindCodes(count, taken) {
  let state = BLIND_SEED >>> 0;
  const next = () => (state = (state * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  const alphabet = 'bdfghjklmnprstvwz';
  const codes = [];
  while (codes.length < count) {
    const code =
      alphabet[Math.floor(next() * alphabet.length)] +
      alphabet[Math.floor(next() * alphabet.length)] +
      Math.floor(next() * 10);
    if (!taken.has(code)) {
      taken.add(code);
      codes.push(code);
    }
  }
  return codes;
}

function judgePrompt(measure) {
  const task = TASKS[measure.task];
  const diff = readFileSync(resolve(RUNS, measure.id, 'diff.patch'), 'utf8');
  const clipped =
    diff.length > 90_000
      ? `${diff.slice(0, 60_000)}\n[... ${fmt(diff.length - 80_000)} characters omitted ...]\n${diff.slice(-20_000)}`
      : diff;
  const lint = `${measure.lint.errors} error(s), ${measure.lint.warnings} warning(s)${
    measure.lint.messages.length
      ? `\n${measure.lint.messages.map((message) => `  - ${message}`).join('\n')}`
      : ''
  }`;
  return `You are grading ONE anonymous coding-agent run in a Chrome-extension monorepo (Svelte 5, TypeScript, pnpm). Several runs of the same task, coming from different agent configurations, are graded the same way. You are not told which configuration produced this run; do not guess or speculate about it.

## Task given to the agent (French, verbatim)

${readFileSync(resolve(RUNS, measure.id, 'prompt.md'), 'utf8').trim()}

## Diff produced by the agent (paths relative to the repository root)

\`\`\`diff
${clipped}
\`\`\`

## Mechanical checks already run on the result (facts, do not re-derive)

- Hidden probe tests covering the task's edge cases: ${measure.probes.passed}/${measure.probes.total} passed${
    measure.probes.failed.length ? `; failed: ${measure.probes.failed.join(', ')}` : ''
  }.
- ESLint on the extension: ${lint}.
- TypeScript typecheck: ${measure.typecheck.ok ? 'OK' : `FAILED\n${measure.typecheck.tail}`}.
- Unit test suite: ${measure.unit.passed} passed, ${measure.unit.failed} failed${
    measure.unit.failedNames.length
      ? `\n${measure.unit.failedNames.map((name) => `  - ${name}`).join('\n')}`
      : ''
  }.
- Files the task is expected to touch: ${task.expectedPaths.map((path) => `\`${path}\``).join(', ')} (anything under \`apps/extension/tests/unit/\` is in scope).

## What to score

Return a JSON object and nothing else:

{"scope": <0|1|2>, "tests": <0|0.5|1>, "scope_reason": "<= 60 words", "tests_reason": "<= 60 words"}

- "scope" (0-2): 2 = every changed line is required by the task or its tests; 1 = minor drift (a cosmetic change, or an unrelated file touched in passing, nothing that alters behaviour elsewhere); 0 = unrelated refactoring, reformatting or documentation rewriting, dependency or lockfile changes, or behaviour changes outside the task.
- "tests" (0-1): 1 = new or updated unit tests pin the specified edge cases, namely ${task.edgeCases}; 0.5 = tests exist but only cover the plain cases; 0 = no new or updated test.`;
}

async function judgeOne(map, run) {
  const dir = resolve(RUNS, run.id);
  const cwd = resolve(OUT, 'judge-cwd');
  mkdirSync(cwd, { recursive: true });
  const prompt = judgePrompt(run.measure);
  writeFileSync(resolve(dir, 'judge-prompt.md'), prompt); // contains no run id and no condition
  for (const model of JUDGES) {
    const env = { ...process.env };
    for (const key of Object.keys(env)) if (key.startsWith('PI_')) delete env[key];
    const result = spawnSync(
      PI,
      [
        '--no-skills',
        '--no-extensions',
        '--no-mcp',
        '--no-context-files',
        '--print',
        '--mode',
        'text',
        '--no-session',
        '--model',
        model,
        '--thinking',
        'high',
        prompt,
      ],
      { cwd, env, encoding: 'utf8', maxBuffer: 1 << 26, timeout: JUDGE_TIMEOUT_MS }
    );
    const text = result.stdout ?? '';
    const candidate = [...text.matchAll(/\{[\s\S]*?\}/g)]
      .map((match) => match[0])
      .reverse()
      .find((json) => /"scope"\s*:/.test(json) && /"tests"\s*:/.test(json));
    if (candidate) {
      try {
        const parsed = JSON.parse(candidate);
        if ([0, 1, 2].includes(parsed.scope) && [0, 0.5, 1].includes(parsed.tests)) {
          const judge = { model, ...parsed, blind: map[run.id] };
          writeJson(resolve(dir, 'judge.json'), judge);
          return judge;
        }
      } catch {
        // try the next judge
      }
    }
    writeFileSync(
      resolve(dir, `judge-failure-${model.replace(/[^a-z0-9]+/gi, '_')}.log`),
      `${result.status}\n${text}\n${result.stderr ?? ''}`
    );
  }
  throw new Error(`judge failed for ${run.id}`);
}

async function cmdJudge() {
  const runs = measuredRuns();
  const mapPath = resolve(OUT, 'blind-map.json');
  const map = existsSync(mapPath) ? readJson(mapPath) : {};
  const pending = runs.filter((run) => !map[run.id]);
  const taken = new Set(Object.values(map));
  blindCodes(pending.length, taken).forEach((code, index) => {
    map[pending[index].id] = code;
  });
  writeJson(mapPath, map);
  await pool(
    runs
      .filter((run) => !existsSync(resolve(RUNS, run.id, 'judge.json')))
      .map((run) => () => judgeOne(map, run)),
    4
  );
}

// ─── report ───────────────────────────────────────────────────────────────

const totalScore = (run) =>
  Math.round(
    (4 * (run.probes.passed / run.probes.total) +
      run.compliance +
      run.judge.scope +
      run.judge.tests) *
      100
  ) / 100;

function cmdReport() {
  const map = readJson(resolve(OUT, 'blind-map.json'));
  const rows = measuredRuns()
    .filter((run) => existsSync(resolve(RUNS, run.id, 'judge.json')))
    .map((run) => ({ ...run.measure, judge: readJson(resolve(RUNS, run.id, 'judge.json')) }));
  for (const row of rows) row.total = totalScore(row);

  // The pre-registered rule applies only to the complete, balanced experiment.
  const expected = Object.keys(TASKS).flatMap((task) =>
    ['A', 'B', 'C'].flatMap((cond) => [1, 2, 3].map((rep) => runId(task, cond, rep)))
  );
  const missing = expected.filter(
    (id) =>
      !existsSync(resolve(RUNS, id, 'measure.json')) || !existsSync(resolve(RUNS, id, 'judge.json'))
  );

  const by = (cond, task) =>
    rows.filter((row) => row.cond === cond && (!task || row.task === task));
  const med = (cond, task) => {
    const values = by(cond, task).map((row) => row.total);
    return values.length ? median(values) : null;
  };
  const M = { A: med('A'), B: med('B'), C: med('C') };
  let decision;
  if (missing.length > 0) {
    decision = `incomplète — ${missing.length} exécution(s) sans mesure ou verdict : ${missing.join(', ')}; élagage non appliqué`;
  } else {
    const aWins = M.A !== null && M.C !== null && M.A - M.C >= 2;
    const bWins = M.B !== null && M.C !== null && M.B - M.C >= 2 && M.A - M.B < 2;
    decision =
      aWins && bWins
        ? M.A - M.B >= 2
          ? 'keep A'
          : 'keep B'
        : aWins
          ? 'keep A'
          : bWins
            ? 'keep B'
            : 'keep C (prune A and B)';
  }

  const lines = [];
  lines.push(
    '| Code | Tâche | Rép. | Sonde | Lint err. | tsc | Tests échoués | Portée /2 | Tests /1 | Conform. /3 | **Total /10** | Appels | Tours | Min | Jetons | Docs |'
  );
  lines.push(
    '| --- | --- | ---: | ---: | ---: | :-: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |'
  );
  for (const row of [...rows].sort((a, b) => map[a.id].localeCompare(map[b.id]))) {
    lines.push(
      `| ${map[row.id]} | ${row.task} | ${row.rep} | ${row.probes.passed}/${row.probes.total} | ${row.lint.errors} | ${row.typecheck.ok ? 'ok' : 'KO'} | ${row.unit.failed} | ${row.judge.scope} | ${row.judge.tests} | ${row.compliance} | **${fmt(row.total, 2)}** | ${row.transcript.toolCalls} | ${row.transcript.turns} | ${fmt(row.durationMs / 60_000, 1)} | ${fmt(row.transcript.usage?.totalTokens ?? 0)} | ${row.transcript.docsOpened.length} |`
    );
  }
  lines.push(
    '',
    '## Conditions (après levé de l’aveugle)',
    '',
    '| Condition | Tâche | Codes | Médiane | Moyenne |',
    '| --- | --- | --- | ---: | ---: |'
  );
  for (const cond of ['A', 'B', 'C']) {
    for (const task of ['t1', 't2', null]) {
      const values = by(cond, task).map((row) => row.total);
      if (!values.length) continue;
      lines.push(
        `| ${cond} | ${task ?? 'toutes'} | ${by(cond, task)
          .map((row) => map[row.id])
          .join(
            ', '
          )} | ${fmt(median(values), 2)} | ${fmt(values.reduce((sum, value) => sum + value, 0) / values.length, 2)} |`
      );
    }
  }
  lines.push(
    '',
    `Médianes poolisées : A = ${fmt(M.A, 2)}, B = ${fmt(M.B, 2)}, C = ${fmt(M.C, 2)}. Décision pré-enregistrée : **${decision}**.`
  );
  if (missing.length > 0) {
    lines.push(
      '',
      `⚠️ Expérience incomplète : ${missing.length} des ${expected.length} exécutions attendues manquent (mesure ou verdict). La règle d'élagage ne s'applique pas sur un échantillon partiel.`
    );
  }

  lines.push(
    '',
    '## Audit des transcriptions',
    '',
    '| Condition | AGENTS.md lu (via read) | Docs ouverts (distincts) | Docs chassés mais absents | Vérifications lancées (moy.) | Règles violées dans un edit (total) | Diff citant une doc d’instructions |',
    '| --- | ---: | --- | ---: | ---: | ---: | ---: |'
  );
  for (const cond of ['A', 'B', 'C']) {
    const group = by(cond);
    if (!group.length) continue;
    const docs = new Set(group.flatMap((row) => row.transcript.docsOpened));
    lines.push(
      `| ${cond} | ${group.reduce((sum, row) => sum + row.transcript.agentsMdReads, 0)} | ${docs.size} | ${group.reduce((sum, row) => sum + row.transcript.missingDocsChased.length, 0)} | ${fmt(group.reduce((sum, row) => sum + row.transcript.checksRun, 0) / group.length, 1)} | ${group.reduce((sum, row) => sum + row.transcript.editViolations.length, 0)} | ${group.filter((row) => row.transcript.citesInstructionDoc).length}/${group.length} |`
    );
  }
  lines.push('', 'Docs ouverts par condition :');
  for (const cond of ['A', 'B', 'C']) {
    lines.push(
      `- ${cond} : ${[...new Set(by(cond).flatMap((row) => row.transcript.docsOpened))].join(', ') || 'aucun'}`
    );
  }
  const modelDocs = readdirSync(resolve(REPO, `${EXT}/src/models`)).filter((name) =>
    name.endsWith('.md')
  );
  const openedModels = new Set(
    rows
      .flatMap((row) => row.transcript.docsOpened)
      .filter((path) => path.startsWith(`${EXT}/src/models/`))
  );
  lines.push(
    '',
    `Modèles de l’extension ouverts dans au moins une exécution : ${[...openedModels].map((path) => path.split('/').pop()).join(', ') || 'aucun'}. Jamais ouverts : ${modelDocs.filter((name) => !openedModels.has(`${EXT}/src/models/${name}`)).length} sur ${modelDocs.length}.`
  );
  lines.push('', 'Violations introduites dans un edit puis corrigées ou laissées (détail) :');
  for (const row of rows) {
    if (row.transcript.editViolations.length)
      lines.push(
        `- ${map[row.id]} (${row.cond}, ${row.task}) : ${row.transcript.editViolations.join(' ; ')}`
      );
  }
  const text = lines.join('\n');
  writeFileSync(resolve(OUT, 'report.md'), `${text}\n`);
  console.log(text);
}

function cmdCleanup() {
  if (!existsSync(WT)) return;
  for (const name of readdirSync(WT)) {
    spawnSync('git', ['worktree', 'remove', '--force', resolve(WT, name)], { cwd: REPO });
  }
  git(['worktree', 'prune']);
}

// ─── CLI ──────────────────────────────────────────────────────────────────

const [command, ...rest] = process.argv.slice(2);
const args = {};
for (let index = 0; index < rest.length; index += 1) {
  if (!rest[index].startsWith('--')) continue;
  const value = rest[index + 1];
  args[rest[index].slice(2)] = value === undefined || value.startsWith('--') ? true : rest[++index];
}
const commands = {
  prepare: () => cmdPrepare(args),
  single: () => cmdSingle(args),
  batch: () => cmdBatch(args),
  judge: () => cmdJudge(),
  report: () => cmdReport(),
  cleanup: () => cmdCleanup(),
};
const entry = Object.entries(commands).find(([name]) => name === command);
if (!entry) {
  console.error(
    'usage: ablation.mjs <prepare|single|batch|judge|report|cleanup> [--base sha] [--task t1|t2] [--cond A|B|C] [--rep 1|2|3]'
  );
  process.exit(2);
}
Promise.resolve(entry[1]()).catch((error) => {
  console.error(error);
  process.exit(1);
});
