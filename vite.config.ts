import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// p5 all'avvio scarica le traduzioni dei suoi messaggi d'errore (anche da un cdn esterno):
// non servono, il tool non deve fare richieste fuori dal proprio sito
const p5Offline: Plugin = {
  name: 'p5-offline',
  transform(code, id) {
    if (/p5[\\/]dist[\\/]fes-[^\\/]*\.js$/.test(id)) return { code: code.replaceAll('await fetch(', 'await Promise.reject('), map: null }
  },
}

export default defineConfig({
  // percorsi relativi: la stessa build funziona in locale e su github pages
  base: './',
  plugins: [p5Offline, react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  build: {
    // p5 è grande ma si scarica a parte, dopo l'interfaccia
    chunkSizeWarningLimit: 1300,
    // react in un file a parte: cambia di rado e resta nella cache del browser
    rolldownOptions: {
      output: { codeSplitting: { groups: [{ name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ }] } },
    },
  },
  server: { port: 8137 },
})
