import { resolve } from 'node:path'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { browserTargets } from '../../scripts/build-options'

import type { LogLevel } from 'vite'

const logLevel = process.env.LOG_LEVEL

export default defineConfig(() => {
  return {
    logLevel: (logLevel || 'info') as LogLevel,
    build: {
      target: browserTargets,
      outDir: 'dist',
      sourcemap: false,
      lib: {
        entry: resolve(__dirname, 'vue/index.ts'),
        formats: ['es', 'cjs'],
        fileName: format => `index.${format === 'es' ? 'mjs' : 'cjs'}`,
      },
      rolldownOptions: {
        external: ['vue'],
      },
    },
    plugins: [vue()],
  }
})
