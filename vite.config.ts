import { defineConfig } from 'vite'
import { resolve } from 'node:path'
import { protocolId, spritesId } from './tools/build-id.mjs'

export default defineConfig(({ command }) => ({
  root: 'client',
  resolve: {
    alias: {
      '@shared': resolve(__dirname, 'shared/src'),
    },
  },
  // při vývoji běží klient i server ze stejných zdrojáků, otisky nejsou potřeba
  define: command === 'build' ? { __PROTOCOL__: JSON.stringify(protocolId()), __SPRITES__: JSON.stringify(spritesId()) } : {},
  server: { port: 5180, strictPort: true },
  build: {
    outDir: '../dist',
    emptyOutDir: true,
  },
}))
