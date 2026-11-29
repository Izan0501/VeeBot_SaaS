import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { visualizer } from 'rollup-plugin-visualizer'

// Benchmarks de detect-gpu servidos desde el paquete instalado (en dev) y copiados al build, en
// /gpu-benchmarks: la detección del tier de la landing no le pide nada a unpkg (ADR-16).
const BENCHMARKS = join(dirname(fileURLToPath(import.meta.url)), 'node_modules/detect-gpu/dist/benchmarks')

function gpuBenchmarks() {
  return {
    name: 'veebot-gpu-benchmarks',
    configureServer(server) {
      server.middlewares.use('/gpu-benchmarks', (req, res, next) => {
        const file = normalize(join(BENCHMARKS, (req.url ?? '').split('?')[0]))
        if (!file.startsWith(BENCHMARKS) || !file.endsWith('.json') || !existsSync(file)) return next()
        res.setHeader('Content-Type', 'application/json')
        res.end(readFileSync(file))
      })
    },
    generateBundle() {
      for (const name of readdirSync(BENCHMARKS).filter((f) => f.endsWith('.json'))) {
        this.emitFile({ type: 'asset', fileName: `gpu-benchmarks/${name}`, source: readFileSync(join(BENCHMARKS, name)) })
      }
    },
  }
}

// Precarga de la fuente del hero (Archivo, latino, eje wdth) solo en la landing: un script inline en el <head>
// agrega el <link rel="preload"> si la ruta es "/", con la URL con hash del build. En dev no hace nada.
function landingFontPreload() {
  return {
    name: 'veebot-landing-font-preload',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        const asset = Object.values(ctx.bundle ?? {}).find((f) => f.type === 'asset' && /archivo-latin-wdth-normal.*\.woff2$/.test(f.fileName))
        if (!asset) return []
        const href = JSON.stringify(`/${asset.fileName}`)
        return [{
          tag: 'script',
          injectTo: 'head-prepend',
          children: `if(location.pathname==='/'){var l=document.createElement('link');l.rel='preload';l.as='font';l.type='font/woff2';l.crossOrigin='anonymous';l.href=${href};document.head.appendChild(l)}`,
        }]
      },
    },
  }
}

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    gpuBenchmarks(),
    landingFontPreload(),
    // `npm run analyze` genera dist/stats.html: sirve para verificar que three no entre al chunk inicial.
    mode === 'analyze' && visualizer({ filename: 'dist/stats.html', gzipSize: true, template: 'treemap' }),
  ].filter(Boolean),
  // El frontend corre en el host con `npm run dev`; ya no se construye en Docker,
  // así que no hacen falta `host: true` ni el polling del watcher.
  //
  // Con el binding por defecto Vite escucha en `localhost` ([::1]): funcionan
  // http://localhost:5173 y los subdominios de tenant (http://acme.localhost:5173),
  // pero no http://127.0.0.1:5173. Si hace falta IPv4: `npm run dev -- --host 127.0.0.1`.
  server: {
    strictPort: true,
    port: 5173,
    // Allow *.localhost subdomains (tenant portals in local dev)
    // e.g. gzstms.localhost:5173 → served by this Vite instance
    allowedHosts: 'all',
  }
}))
