// This config is for building library, do not use to create serve.

import { resolve } from 'node:path'
import { readFileSync } from 'node:fs'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueJsx from '@vitejs/plugin-vue-jsx'
import glob from 'fast-glob'
import MagicString from 'magic-string'
import { visualizer } from 'rollup-plugin-visualizer'
import { browserTargets, moduleEntryName, productionMinify } from './scripts/build-options'

import type { LogLevel, Plugin, UserConfig } from 'vite'

interface Manifest {
  dependencies?: Record<string, string>,
  peerDependencies?: Record<string, string>,
  version?: string,
}

const pkg = JSON.parse(readFileSync(resolve(__dirname, 'package.json'), 'utf-8')) as Manifest
const logLevel = process.env.LOG_LEVEL

const externalPkgs = ['@vue'].concat(
  Object.keys(pkg.dependencies || {}),
  Object.keys(pkg.peerDependencies || {}),
)
const external = (id: string) => externalPkgs.some(p => p === id || id.startsWith(`${p}/`))

export default defineConfig(async (): Promise<UserConfig> => {
  const input = await glob('components/**/*.{ts,vue}', {
    cwd: __dirname,
    absolute: true,
    onlyFiles: true,
    ignore: ['**/tests/**'],
  })

  input.push(resolve(__dirname, 'index.ts'))

  return {
    logLevel: (logLevel || 'info') as LogLevel,
    publicDir: false,
    define: {
      __VERSION__: JSON.stringify(pkg.version),
    },
    resolve: {
      alias: [
        { find: /^@\/components/, replacement: resolve(__dirname, 'components') },
        { find: /^@\/directives/, replacement: resolve(__dirname, 'directives') },
        // { find: '@vexip-ui/config', replacement: resolve(__dirname, 'common/config/src') }
      ],
    },
    build: {
      target: browserTargets,
      outDir: 'es',
      sourcemap: true,
      lib: {
        entry: resolve(__dirname, 'index.ts'),
        name: 'VexipUI',
      },
      rolldownOptions: {
        input,
        external,
        output: [
          {
            format: 'cjs',
            minify: productionMinify,
            preserveModules: true,
            preserveModulesRoot: __dirname,
            dir: 'lib',
            entryFileNames: chunk => entryName(chunk.facadeModuleId, 'cjs'),
          },
          {
            format: 'es',
            minify: productionMinify,
            preserveModules: true,
            preserveModulesRoot: __dirname,
            dir: 'es',
            entryFileNames: chunk => entryName(chunk.facadeModuleId, 'mjs'),
          },
        ],
        treeshake: false,
      },
      chunkSizeWarningLimit: 10000,
    },
    plugins: [
      createResolvePlugin(),
      vue(),
      vueJsx(),
      visualizer({
        filename: 'temp/stats-[format].html',
        gzipSize: true,
        brotliSize: true,
      }) as any,
    ],
  }
})

function createResolvePlugin(): Plugin {
  const rootRE = /vexip-ui\//g

  return {
    name: 'vexip-ui:resolve',

    enforce: 'pre',

    resolveId(id) {
      if (id.startsWith('@/style')) {
        return {
          id: id.replace(/@\/style\/(.+).scss$/, 'vexip-ui/style/$1.scss'),
          external: 'absolute',
        }
      }

      if (id.startsWith('@/css')) {
        return {
          id: id.replace(/@\/css\/(.+).css$/, 'vexip-ui/css/$1.css'),
          external: 'absolute',
        }
      }
    },

    renderChunk(code, chunk) {
      if (styleEntryName(chunk.facadeModuleId)) {
        code = code.replace(rootRE, '../../')

        return {
          code,
          map: new MagicString(code).generateMap(),
        }
      }
    },
  }
}

function styleEntryName(id: string | null) {
  const match = id?.match(/\/components\/(?:([^/]+)\/)?(style|css)\.ts$/)
  return match && `${match[2]}/${match[1] || 'index'}`
}

function entryName(id: string | null, extension: string) {
  return `${styleEntryName(id) || moduleEntryName(id, __dirname)}.${extension}`
}
