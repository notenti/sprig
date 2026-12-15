// Formatting (Oxfmt), linting (Oxlint, type-aware) and the pre-commit check for the whole
// monorepo, through Vite+. Run `npx vp check` at the root (`--fix` to fix what it can); CI runs
// the same. Per-package settings go in `overrides` here, not in a package's own config.
import { defineConfig } from 'vite-plus';

// Written by scripts, not by hand: formatting them would make the scripts' checks fail.
const generated = [
  '**/package-lock.json',
  'apps/mobile/src/features/growth/standardsData.ts',
  'apps/mobile/targets/widget/Assets.xcassets/**',
  'docs/brand/icon/**',
];

// Build output and native folders made by `expo prebuild` / `cf`.
const untracked = [
  '**/node_modules/**',
  '**/dist/**',
  '**/.expo/**',
  '**/.cloudflare/**',
  '**/.wrangler/**',
  'apps/mobile/android/**',
  'apps/mobile/ios/**',
];

export default defineConfig({
  fmt: {
    singleQuote: true,
    printWidth: 120,
    ignorePatterns: [...generated, ...untracked],
  },
  lint: {
    ignorePatterns: [...generated, ...untracked],
    plugins: ['typescript', 'unicorn', 'oxc', 'import'],
    categories: {
      correctness: 'error',
      suspicious: 'warn',
    },
    options: { typeAware: true, typeCheck: true },
    rules: {
      // Casts at the edges (SQLite rows, JSON, TinyBase cells) are deliberate and checked nearby.
      'typescript/no-unsafe-type-assertion': 'off',
      // TypeScript already checks every path returns the declared type.
      'typescript/consistent-return': 'off',
      // Sorting a fresh array in place is fine; toSorted() is no clearer.
      'unicorn/no-array-sort': 'off',
      'unicorn/no-array-reverse': 'off',
      // Small helpers inside a component or function read better next to their use.
      'unicorn/consistent-function-scoping': 'off',
      'eslint/no-shadow': 'off',
      'eslint/no-underscore-dangle': 'off',
      // `<T>(s: string): T` is the plain way to type a parse; the loops flagged stop on another condition.
      'typescript/no-unnecessary-type-parameters': 'off',
      'eslint/no-unmodified-loop-condition': 'off',
      // `const { id, ...rest } = entry` drops `id` on purpose; `_` marks a parameter that isn't used.
      'eslint/no-unused-vars': ['error', { ignoreRestSiblings: true, argsIgnorePattern: '^_' }],
      // Spread splits a string by code point: the strings spread here are invite codes and figures.
      'typescript/no-misused-spread': 'off',
      // `Animated.createAnimatedComponent`, `import WebSocket from 'ws'` and `import 'expo-router/entry'`
      // are how those libraries document themselves.
      'import/no-named-as-default-member': 'off',
      'import/no-named-as-default': 'off',
      'import/no-unassigned-import': 'off',
    },
    overrides: [
      {
        files: ['apps/mobile/**/*.{ts,tsx,js}'],
        plugins: ['react'],
        env: { browser: true },
        rules: {
          // React 17+'s JSX transform needs no React in scope.
          'react/react-in-jsx-scope': 'off',
          'react/rules-of-hooks': 'error',
          'react/exhaustive-deps': 'error',
          // These assume the React Compiler, which the app doesn't use; exhaustive-deps covers effects.
          'react/exhaustive-effect-dependencies': 'off',
          'react/memo-dependencies': 'off',
          'react/immutability': 'off',
        },
      },
      {
        files: ['**/scripts/**', '**/*.config.{js,ts}', '**/*.mts', '.claude/**'],
        env: { node: true },
      },
      {
        files: ['**/test/**', '**/*.test.ts'],
        plugins: ['vitest'],
        rules: {
          // `expect(value, 'what it is')` names the failing case.
          'vitest/valid-expect': ['error', { maxArgs: 2 }],
          'vitest/expect-expect': ['error', { assertFunctionNames: ['expect', 'expect*'] }],
        },
      },
      {
        // Test helpers that sign in or read a reply check each step on the way.
        files: ['**/test/helpers.ts'],
        plugins: ['vitest'],
        rules: { 'vitest/no-standalone-expect': 'off' },
      },
    ],
  },
  staged: {
    '*': 'vp check --fix',
  },
});
