import { resolve } from 'node:path'
import { readFileSync } from 'node:fs'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { browserTargets, moduleEntryName } from '../../scripts/build-options'

import type { LogLevel, UserConfig } from 'vite'

const logLevel = process.env.LOG_LEVEL
const vueDir = resolve(__dirname, 'vue')

const pkg = JSON.parse(readFileSync(resolve(__dirname, 'package.json'), 'utf-8'))

const externalPkgs = ['@vue'].concat(
  Object.keys(pkg.dependencies || {}),
  Object.keys(pkg.peerDependencies || {}),
)
const external = (id: string) => externalPkgs.some(p => p === id || id.startsWith(`${p}/`))

export default defineConfig(async (): Promise<UserConfig> => {
  return {
    logLevel: (logLevel || 'info') as LogLevel,
    build: {
      target: browserTargets,
      outDir: 'es',
      sourcemap: false,
      lib: {
        entry: resolve(__dirname, 'vue/index.ts'),
        name: 'VexipUIIcon',
      },
      rolldownOptions: {
        input: [resolve(__dirname, 'vue/index.ts')],
        external,
        output: [
          {
            format: 'cjs',
            preserveModules: true,
            preserveModulesRoot: vueDir,
            dir: 'lib',
            entryFileNames: chunk => `${moduleEntryName(chunk.facadeModuleId, vueDir)}.js`,
          },
          {
            format: 'es',
            preserveModules: true,
            preserveModulesRoot: vueDir,
            dir: 'es',
            entryFileNames: chunk => `${moduleEntryName(chunk.facadeModuleId, vueDir)}.mjs`,
          },
        ],
      },
    },
    plugins: [
      vue(),
      {
        name: 'vexip-ui:icons-commonjs',
        generateBundle(output) {
          if (output.format === 'cjs') {
            this.emitFile({
              type: 'asset',
              fileName: 'package.json',
              source: '{"type":"commonjs"}\n',
            })
          }
        },
      },
    ],
  }
})
