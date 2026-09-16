import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  // El frontend corre en el host con `npm run dev`; ya no se construye en Docker,
  // así que no hacen falta `host: true` ni el polling del watcher.
  server: {
    strictPort: true,
    port: 5173,
    // Allow *.localhost subdomains (tenant portals in local dev)
    // e.g. gzstms.localhost:5173 → served by this Vite instance
    allowedHosts: 'all',
  }
})
