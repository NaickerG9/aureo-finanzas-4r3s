import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Proxy de desarrollo hacia la web oficial del BCV.
// Reutiliza la misma fuente que `bcv_api.html` del proyecto original,
// evitando el bloqueo CORS del navegador en desarrollo.
export default defineConfig({
  // base relativa: funciona en GitHub Pages (subcarpeta) y dentro de Capacitor.
  base: './',
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api/bcv': {
        target: 'https://www.bcv.org.ve',
        changeOrigin: true,
        secure: false,
        rewrite: (path) => path.replace(/^\/api\/bcv/, '') || '/',
        headers: {
          'User-Agent':
            'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
        },
      },
    },
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1500,
  },
});
