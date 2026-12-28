import { defineConfig } from 'vitest/config'
import { resolve } from 'node:path'

// Vlastní config: vite.config.ts má root v client/, testy v tests/ by se jinak nenašly.
export default defineConfig({
  root: __dirname,
  resolve: { alias: { '@shared': resolve(__dirname, 'shared/src') } },
  test: { include: ['tests/**/*.test.ts'] },
})
