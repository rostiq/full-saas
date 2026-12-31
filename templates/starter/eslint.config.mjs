import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import hooks from 'eslint-plugin-react-hooks';
import { jsxGovernance } from './scripts/jsx-governance.mjs';
import { workspaceBoundaries } from './scripts/workspace-boundaries.mjs';

export default [
  { ignores: ['**/dist/**', '**/storybook-static/**', '**/.worker-dist/**', '**/.wrangler/**', '**/node_modules/**', 'playwright-report/**', 'test-results/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.ts', '**/*.tsx'],
    plugins: { 'full-saas': { rules: { 'declarative-jsx': jsxGovernance, 'workspace-boundaries': workspaceBoundaries } }, 'react-hooks': hooks },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
      'full-saas/declarative-jsx': 'error',
      'full-saas/workspace-boundaries': 'error',
      'complexity': ['error', 12],
    },
  },
  {
    files: ['scripts/**/*.mjs'],
    rules: { 'no-undef': 'off' },
  },
];
