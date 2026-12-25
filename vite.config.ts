import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const proxy = { '/api': process.env.API_ORIGIN ?? 'http://127.0.0.1:3000' }

// The app calls /api on its own origin. In development Vite forwards that to the backend.
export default defineConfig({
  plugins: [react()],
  server: { proxy },
  preview: { proxy },
})
