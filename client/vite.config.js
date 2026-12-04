import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  build: { chunkSizeWarningLimit: 1000 },
  // In dev, forward API calls to the Express server so the app runs on one origin.
  server: { proxy: { '/api': 'http://localhost:4000' } },
})
