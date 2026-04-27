// LOVARTFAKE ESLint flat config (v9+)
// 简化版:TypeScript 基础规则 + 项目特定豁免。Next 自身 build 会做 Web Vitals 检查。

import tsParser from '@typescript-eslint/parser';
import tsPlugin from '@typescript-eslint/eslint-plugin';

export default [
  {
    ignores: [
      'node_modules/**',
      '.next/**',
      'out/**',
      '.recovery_archive/**',
      'verifications/**',
      'data/**',
      'public/**',
      'next-env.d.ts',
    ],
  },
  {
    files: ['**/*.{ts,tsx,mts}'],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        ecmaVersion: 'latest',
        sourceType: 'module',
        ecmaFeatures: { jsx: true },
      },
    },
    plugins: {
      '@typescript-eslint': tsPlugin,
      // 假声明几个 plugin 命名空间,让源码里的 eslint-disable 指令不报「rule not found」
      '@next/next': {
        rules: {
          // 注册成 no-op,源码里的 disable-next-line 不再报「unknown rule」
          'no-img-element': { meta: {}, create: () => ({}) },
          'no-html-link-for-pages': { meta: {}, create: () => ({}) },
        },
      },
      'react-hooks': {
        rules: {
          'exhaustive-deps': { meta: {}, create: () => ({}) },
          'purity': { meta: {}, create: () => ({}) },
          'rules-of-hooks': { meta: {}, create: () => ({}) },
        },
      },
      'react': {
        rules: {
          'no-unescaped-entities': { meta: {}, create: () => ({}) },
        },
      },
    },
    linterOptions: {
      reportUnusedDisableDirectives: false,
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/ban-ts-comment': 'warn',
      'no-unused-vars': 'off',
      'no-console': 'off',
      // 假规则注册成 off
      '@next/next/no-img-element': 'off',
      '@next/next/no-html-link-for-pages': 'off',
      'react-hooks/exhaustive-deps': 'off',
      'react-hooks/purity': 'off',
      'react-hooks/rules-of-hooks': 'off',
      'react/no-unescaped-entities': 'off',
    },
  },
];
