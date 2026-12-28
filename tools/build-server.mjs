import { build } from 'esbuild'
import { protocolId } from './build-id.mjs'

await build({
  entryPoints: ['server/src/index.ts'],
  bundle: true,
  platform: 'node',
  target: 'node18',
  outfile: 'dist-server/server.cjs',
  tsconfig: 'tsconfig.json',
  define: { __PROTOCOL__: JSON.stringify(protocolId()) },
  logLevel: 'info',
})
