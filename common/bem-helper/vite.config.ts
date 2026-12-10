import { defineConfig } from 'vite'
import dts from 'vite-plugin-dts'
import { browserTargets } from '../../scripts/build-options'

export default defineConfig({
  build: {
    target: browserTargets,
    sourcemap: true,
    lib: {
      entry: 'src/index.ts',
      formats: ['cjs', 'es'],
      fileName: format => `index.${format === 'es' ? 'mjs' : 'cjs'}`,
    },
    rolldownOptions: {
      external: ['@vue', 'vue'],
    },
  },
  plugins: [dts({ rollupTypes: true })],
})
