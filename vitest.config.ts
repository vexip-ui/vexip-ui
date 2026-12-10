import { resolve } from 'node:path'
import { readdirSync, statSync } from 'node:fs'

import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import vueJsx from '@vitejs/plugin-vue-jsx'
import projects from './vitest.workspace.js'

const rootDir = __dirname
const dirs = readdirSync(__dirname).filter(f => statSync(resolve(rootDir, f)).isDirectory())

export default defineConfig({
  root: rootDir,
  resolve: {
    alias: [
      { find: /^@\/(.+)/, replacement: resolve(__dirname, '$1') },
      {
        find: /^@vexip-ui\/(bem-helper|utils|hooks|config)/,
        replacement: resolve(__dirname, 'common/$1/src'),
      },
    ],
  },
  optimizeDeps: {
    include: ['@vexip-ui/icons'],
  },
  test: {
    projects,
    include: ['components/*/tests/*.spec.{ts,tsx}'],
    environment: 'happy-dom',
    clearMocks: true,
    setupFiles: [resolve(rootDir, 'scripts/test-setup.ts')],
    coverage: {
      exclude: [
        ...dirs.filter(f => f !== 'components').map(f => `${f}/**`),
        '**/*.style.ts',
        '**/*.css.ts',
      ],
      reporter: ['text', 'html'],
      include: ['**/*.{ts,tsx,vue}'],
    },
    testTimeout: 10000,
  },
  plugins: [vue(), vueJsx()],
})
