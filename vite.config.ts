import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  // percorsi relativi: la stessa build funziona in locale e su github pages
  base: './',
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  build: {
    // react in un file a parte: cambia di rado e resta nella cache del browser
    rolldownOptions: {
      output: { codeSplitting: { groups: [{ name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ }] } },
    },
  },
  // DERIVA_LAB: server condiviso per le prove, le pagine non si ricaricano da sole
  server: { port: 8137, hmr: process.env.DERIVA_LAB ? false : undefined },
})
