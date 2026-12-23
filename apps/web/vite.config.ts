import { cpSync, existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'

const DATA_DIR = fileURLToPath(new URL('../../data/processed', import.meta.url))

function processedDataPlugin(): Plugin {
  let root = process.cwd()
  let outDir = 'dist'

  return {
    name: 'processed-data',
    configResolved(config) {
      root = config.root
      outDir = config.build.outDir
    },
    configureServer(server) {
      server.middlewares.use('/data', (req, res, next) => {
        const rawPath = decodeURIComponent((req.url ?? '/').split('?')[0] ?? '/')
        if (!rawPath || rawPath === '/') return next()
        const filePath = path.resolve(DATA_DIR, `.${rawPath}`)
        if (
          !filePath.startsWith(`${DATA_DIR}${path.sep}`) ||
          !existsSync(filePath) ||
          !statSync(filePath).isFile()
        ) {
          return next()
        }
        res.setHeader(
          'Content-Type',
          filePath.endsWith('.json')
            ? 'application/json; charset=utf-8'
            : 'application/octet-stream',
        )
        res.end(readFileSync(filePath))
      })
    },
    closeBundle() {
      cpSync(DATA_DIR, path.resolve(root, outDir, 'data'), { recursive: true })
    },
  }
}

export default defineConfig({
  plugins: [vue(), processedDataPlugin()],
})
