import { relative } from 'node:path'

import { Features } from 'lightningcss'

/** 延用 Vite 6 的浏览器目标，保持发布产物的语法兼容性。 */
export const browserTargets = ['es2020', 'edge88', 'firefox78', 'chrome87', 'safari14']

/** 保留逻辑属性，避免按书写方向重复展开整套样式。 */
export const lightningcss = { exclude: Features.LogicalProperties }

/** 保留旧版发布包的 Vue 单文件组件和脚本子模块路径。 */
export function moduleEntryName(id: string | null, root: string) {
  if (id?.endsWith('.vue')) return '[name].vue'

  const script = id?.match(/^(.+\.vue)\?vue&type=script(?:&|$)/)
  if (script) return relative(root, script[1]).replaceAll('\\', '/') + '2'

  return '[name]'
}

/** 仅消除调试语句和无用的日志调用，保留日志参数中的副作用。 */
export const productionMinify = {
  compress: {
    dropDebugger: true,
    treeshake: { manualPureFunctions: ['console.log'] },
  },
}
