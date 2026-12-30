import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({
  base: './',
  plugins: [react()],
  worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 1200, rollupOptions: { output: { manualChunks: (id) => (id.includes('node_modules/three') ? 'three' : id.includes('node_modules/katex') ? 'katex' : undefined) } } },
  server: { port: 5188, strictPort: true, host: '127.0.0.1' },
  preview: { port: 5189, strictPort: true, host: '127.0.0.1' },
})
