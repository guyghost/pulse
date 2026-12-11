/**
 * ESLint Flat Configuration for MissionPulse
 *
 * ESLint v9 flat config format with:
 * - TypeScript strict mode + type-checked rules
 * - Svelte 5 with runes syntax support
 * - Functional Core / Imperative Shell architecture enforcement
 * - Chrome Extension API globals
 */

import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import svelte from 'eslint-plugin-svelte';
import globals from 'globals';

/** Imports that only exist for legacy (pre-runes) Svelte. */
const LEGACY_SVELTE_IMPORTS = [
  {
    name: 'svelte/store',
    message: 'Use Svelte 5 $state runes for state management, not legacy svelte stores.',
  },
  {
    name: 'svelte',
    importNames: ['createEventDispatcher'],
    message: 'Use callback props ($props) instead of createEventDispatcher().',
  },
];

export default tseslint.config(
  // ─── Global ignores ──────────────────────────────────────────────────
  {
    ignores: [
      'dist/',
      'node_modules/',
      '.svelte-kit/',
      'coverage/',
      'test-results/',
      'landing/',
      // Svelte files that use svelte:boundary (not supported by eslint-plugin-svelte yet)
      'src/sidepanel/App.svelte',
      // Playwright/Node QA harness scripts (.mjs) use browser + Node globals
      // (window, document, console, process) that the base recommended config
      // flags as no-undef. They are not part of the strict FC&IS app surface.
      'tests/e2e/**/*.mjs',
      '.claude/',
      '.worktrees/',
    ],
  },

  // ─── Base: ESLint recommended rules ──────────────────────────────────
  js.configs.recommended,

  // ─── Svelte: recommended + prettier-compatible rules ─────────────────
  // These are properly scoped to **/*.svelte files
  ...svelte.configs['flat/recommended'],
  ...svelte.configs['flat/prettier'],

  // ─── TypeScript files: recommended + type-checked rules ──────────────
  {
    files: ['**/*.ts'],
    extends: [...tseslint.configs.recommended],
    languageOptions: {
      parserOptions: {
        project: './tsconfig.eslint.json',
      },
      globals: {
        ...globals.browser,
        ...globals.es2022,
        ...globals.node,
        chrome: 'readonly',
      },
    },
    rules: {
      // TypeScript strict enforcement
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', ignoreRestSiblings: true },
      ],
      '@typescript-eslint/explicit-function-return-type': 'off',
      '@typescript-eslint/explicit-module-boundary-types': 'off',
      '@typescript-eslint/no-non-null-assertion': 'warn',

      // Disable base rules that conflict with TS versions
      'no-undef': 'off', // TypeScript handles this
      'no-unused-vars': 'off', // Use @typescript-eslint/no-unused-vars instead
    },
  },

  // ─── Svelte files: TypeScript parser for <script> blocks ─────────────
  {
    files: ['**/*.svelte'],
    languageOptions: {
      parserOptions: {
        parser: tseslint.parser,
        extraFileExtensions: ['.svelte'],
      },
      globals: {
        ...globals.browser,
        chrome: 'readonly',
        $state: 'readonly',
        $derived: 'readonly',
        $effect: 'readonly',
        $props: 'readonly',
        $bindable: 'readonly',
        $inspect: 'readonly',
      },
    },
    rules: {
      'svelte/no-dom-manipulating': 'warn',
      'no-undef': 'off',
      'no-unused-vars': 'off',
      // Disable rules that conflict with Svelte 5 features (svelte:boundary, etc.)
      'svelte/valid-compile': 'off',
    },
  },

  // ─── Svelte parser errors: ignore files using svelte:boundary (not yet supported) ──
  {
    files: ['src/sidepanel/App.svelte'],
    rules: {
      // svelte:boundary causes "Unknown type:SvelteBoundary" parser error
      // This is a known eslint-plugin-svelte limitation with Svelte 5
    },
  },

  // ─── Svelte 5 runes only ─────────────────────────────────────────────
  // `compilerOptions.runes: true` (vite.config.ts / vitest.config.ts) turns
  // `export let`, `$:`, `$$props`/`$$restProps` and `$store` references into
  // compile errors. ESLint covers what the compiler only deprecates.
  {
    files: ['**/*.ts', '**/*.svelte'],
    rules: {
      'no-restricted-imports': ['error', { paths: LEGACY_SVELTE_IMPORTS }],
    },
  },
  {
    files: ['**/*.svelte'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'SvelteDirective[kind="EventHandler"]',
          message:
            'Use an event attribute (onclick={handler}); on: directives are legacy Svelte 4 syntax.',
        },
        {
          selector: 'SvelteSlotElement, SvelteElement[name.name="slot"]',
          message: 'Use a snippet prop with {@render ...}; <slot> is legacy Svelte 4 syntax.',
        },
      ],
    },
  },

  // ─── Architecture: Functional Core / Imperative Shell ────────────────
  // `src/lib/core/` decides, `src/lib/shell/` acts. Core is pure: no I/O, no
  // async, no clock, no randomness, no console — anything unpredictable
  // (`now`, ids) arrives as a parameter.
  {
    files: ['src/lib/core/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: LEGACY_SVELTE_IMPORTS,
          patterns: [
            {
              group: [
                '**/shell/**',
                '**/state/**',
                '**/ui/**',
                '**/background/**',
                '**/sidepanel/**',
              ],
              message:
                'Core is pure and knows nothing about the shell: shell, state, ui and entry points import core, never the reverse.',
            },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        {
          name: 'fetch',
          message: 'Core is pure: no network I/O. Fetch in the shell and pass the data in.',
        },
        { name: 'indexedDB', message: 'Core is pure: no IndexedDB. Read and write in the shell.' },
        { name: 'chrome', message: 'Core is pure: no chrome.* API. Call it from the shell.' },
        { name: 'localStorage', message: 'Core is pure: no storage I/O. Persist in the shell.' },
        { name: 'sessionStorage', message: 'Core is pure: no storage I/O. Persist in the shell.' },
        {
          name: 'crypto',
          message: 'Core is pure: no crypto. Generate ids in the shell and pass them in.',
        },
        { name: 'Promise', message: 'Core is synchronous: return a Result instead of a Promise.' },
      ],
      'no-restricted-properties': [
        'error',
        ...['Date', 'performance'].map((object) => ({
          object,
          property: 'now',
          message: 'Core never reads the clock: inject `now` from the shell.',
        })),
        {
          object: 'Math',
          property: 'random',
          message: 'Core is deterministic: inject random values from the shell.',
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: 'NewExpression[callee.name="Date"][arguments.length=0]',
          message: 'Core never reads the clock: inject `now` from the shell.',
        },
        ...['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression'].map((type) => ({
          selector: `${type}[async=true]`,
          message: 'Core is synchronous: async functions belong to the shell.',
        })),
        {
          selector: 'AwaitExpression',
          message: 'Core is synchronous: await belongs to the shell.',
        },
        {
          selector: 'MemberExpression[object.name="console"]',
          message: 'Core never logs: return a Result and let the shell decide what to report.',
        },
      ],
    },
  },

  // ─── Extension contexts: the side panel never calls chrome.* itself ──
  // UI components, state modules and the side panel send typed messages
  // through `$lib/shell/messaging/bridge`; the service worker owns storage,
  // cookies and messaging. `shell-boot.ts` runs before the bundle loads and
  // may only message the service worker.
  {
    files: [
      'src/ui/**/*.ts',
      'src/ui/**/*.svelte',
      'src/lib/state/**/*.ts',
      'src/sidepanel/**/*.ts',
      'src/sidepanel/**/*.svelte',
    ],
    rules: {
      'no-restricted-globals': [
        'error',
        {
          name: 'chrome',
          message:
            'The side panel never calls chrome.* directly: send a typed bridge message and let the service worker do it.',
        },
        {
          name: 'indexedDB',
          message:
            'The side panel never opens IndexedDB: ask the service worker through the typed bridge.',
        },
      ],
    },
  },
  {
    files: ['src/sidepanel/shell-boot.ts'],
    rules: {
      'no-restricted-globals': [
        'error',
        {
          name: 'indexedDB',
          message:
            'The side panel never opens IndexedDB: ask the service worker through the typed bridge.',
        },
      ],
    },
  },

  // ─── AI: the model SDK stays inside the AI shell modules ─────────────
  // Everything else goes through `src/lib/shell/ai/` (capabilities, caches,
  // workers). Extend that facade instead of importing the SDK elsewhere.
  {
    files: ['src/**/*.ts', 'src/**/*.svelte'],
    ignores: ['src/lib/shell/ai/**'],
    plugins: { '@typescript-eslint': tseslint.plugin },
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^ai$|^@ai-sdk/',
              message: 'Import the AI SDK only from src/lib/shell/ai/; use its facade elsewhere.',
            },
          ],
        },
      ],
    },
  },

  // ─── General code quality ────────────────────────────────────────────
  {
    files: ['**/*.ts', '**/*.svelte'],
    rules: {
      'no-console': ['warn', { allow: ['warn', 'error', 'debug'] }],
      'prefer-const': 'warn',
      'no-var': 'error',
      eqeqeq: ['error', 'always'],
      curly: ['error', 'all'],
    },
  },

  // ─── Test files: relaxed rules + vitest globals ─────────────────────
  {
    files: ['**/*.test.ts', '**/*.spec.ts', 'tests/**/*.ts'],
    languageOptions: {
      globals: {
        describe: 'readonly',
        it: 'readonly',
        test: 'readonly',
        expect: 'readonly',
        vi: 'readonly',
        beforeEach: 'readonly',
        afterEach: 'readonly',
        beforeAll: 'readonly',
        afterAll: 'readonly',
      },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-non-null-assertion': 'off',
      'no-console': 'off',
      'no-undef': 'off',
    },
  },

  // ─── Dev files: allow console ────────────────────────────────────────
  {
    files: ['src/dev/**/*.ts'],
    rules: {
      'no-console': 'off',
    },
  },

  // ─── Node.js scripts & config files ──────────────────────────────────
  {
    files: ['scripts/**/*.ts', 'vite.config.ts', 'vitest.config.ts', 'playwright.config.ts'],
    rules: {
      'no-console': 'off',
    },
  },
  {
    files: ['scripts/validate-mv3-runtime.mjs'],
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.es2022,
        ...globals.node,
        chrome: 'readonly',
      },
    },
    rules: {
      'no-console': 'off',
    },
  },

  // ─── eslint-plugin-svelte v3: newly-promoted recommended rules ───────────
  // The codebase now fully adopts the v3 recommended rules: `require-each-key`,
  // `no-useless-children-snippet`, `prefer-svelte-reactivity` (SvelteMap/Set/Date),
  // and `prefer-writable-derived` all run at the recommended level (error).
  //
  // `no-navigation-without-resolve` is a SvelteKit-only rule (it expects
  // `resolve()` from `$app/paths`). This app is a Chrome extension built with
  // @crxjs/vite-plugin + plain Svelte (no @sveltejs/kit, no `$app/paths`), so
  // the rule does not apply and is disabled.
  {
    files: ['**/*.ts', '**/*.svelte'],
    rules: {
      'svelte/no-navigation-without-resolve': 'off',
    },
  }
);
