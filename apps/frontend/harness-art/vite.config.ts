// vite --config harness-art/vite.config.ts --port 5470   (ART_DIR=<dir with the png files>)
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import fs from 'fs'

const artDir = process.env['ART_DIR'] ?? path.resolve(__dirname, 'art')

export default defineConfig({
  root: path.resolve(__dirname, '..'),
  plugins: [react(), {
    name: 'harness-assets',
    configureServer(server) {
      server.middlewares.use('/api/assets', (req, res) => {
        const id = decodeURIComponent((req.url ?? '').replace(/^\//, '').split('?')[0])
        const file = path.join(artDir, `${id}.png`)
        if (!/^[a-z0-9-]+$/.test(id) || !fs.existsSync(file)) { res.statusCode = 404; res.end(); return }
        res.setHeader('Content-Type', 'image/png')
        res.end(fs.readFileSync(file))
      })
    },
  }],
  resolve: { alias: { '@meepliton/contracts': path.resolve(__dirname, '../../../packages/contracts/src'), '@meepliton/ui': path.resolve(__dirname, '../../../packages/ui/src') } },
  server: { fs: { strict: false } },
})
