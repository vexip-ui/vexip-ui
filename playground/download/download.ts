import { saveAs } from 'file-saver'
import { compare } from 'compare-versions'

import index from './templates/index.html?raw'
import main from './templates/main.ts?raw'
import pkg from './templates/package.json'
import config from './templates/vite.config.js?raw'
import readme from './templates/README.md?raw'
import vueDts from './templates/vue.d.ts?raw'

import type { ReplStore } from '../store'

export async function downloadProject(store: ReplStore) {
  const { default: JSZip } = await import('jszip')
  const zip = new JSZip()
  const versions: Record<string, string> = {
    vue: __VUE_VERSION__,
    'vexip-ui': __VERSION__,
    ...store.versions,
  }

  const dependencies = { ...pkg.dependencies }

  for (const name of Object.keys(dependencies) as Array<keyof typeof dependencies>) {
    if (versions[name]) {
      dependencies[name] = versions[name]
    }
  }

  const files = store.getFiles()

  for (const file in files) {
    if (file === 'import-map.json') {
      continue
    }

    zip.file(file, files[file])
  }

  // basic structure
  zip.file('index.html', index)
  zip.file('package.json', JSON.stringify({ ...pkg, dependencies }, null, 2) + '\n')
  // 旧版样式已压缩，跳过 Lightning CSS 对非法变量名的再次解析。
  const legacyCss = compare(versions['vexip-ui'] || __VERSION__, '2.3.40', '<=')
  zip.file(
    'vite.config.js',
    config.replace('/* __LEGACY_CSS__ */', legacyCss ? 'cssMinify: false' : ''),
  )
  zip.file('README.md', readme)

  zip.file('src/main.ts', main)
  zip.file('src/vue.d.ts', vueDts)

  const blob = await zip.generateAsync({ type: 'blob' })

  saveAs(blob, 'vexip-project.zip')
}
