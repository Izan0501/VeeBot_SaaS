import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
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
})
