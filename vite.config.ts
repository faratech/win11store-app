import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3001,
    // Loopback only; `vite --host` exposes it to the network.
    host: '127.0.0.1'
  },
  build: {
    outDir: 'dist',
    assetsDir: '',
    // update-controller.sh resolves the entry chunk from dist/.vite/manifest.json
    // instead of guessing with `ls -t`.
    manifest: true,
    rollupOptions: {
      output: {
        entryFileNames: 'index-[hash].js',
        chunkFileNames: '[name]-[hash].js',
        assetFileNames: (assetInfo) => {
          if (assetInfo.name?.endsWith('.css')) {
            return 'index-[hash].css';
          }
          return '[name]-[hash].[ext]';
        }
      }
    }
  }
})