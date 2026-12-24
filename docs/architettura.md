# Architettura

React disegna l'interfaccia. Un motore separato disegna l'animazione su un canvas. Le scene scrivono caratteri in una griglia e non sanno niente di canvas o di React.

## Cartelle

```
src/
  main.tsx            avvio di React e caricamento del font
  App.tsx             stato del progetto e collegamento tra i pannelli
  index.css           colori, spaziature, caratteri (tema Tailwind)
  components/         interfaccia
    Stage.tsx         riquadro dell'anteprima
    Transport.tsx     play, righello, tempo
    Help.tsx          finestra "aiuto"
    panels/           sezioni laterali (pezzi, parole, parametri, griglia, file, export, preset)
    ui/               mattoni: pulsante, cursore, menu, interruttore, finestra
  engine/             motore
    studio.ts         ciclo di disegno, export, file caricati
    compose.ts        chiama la scena e riempie la griglia
    grid.ts           la griglia di caratteri
    atlas.ts          copia la griglia sul canvas
    textmask.ts       trasforma le parole in celle piene o vuote
    words.ts          pulisce le parole
    noise.ts          caso e rumore ripetibili
    palette.ts        i grigi
    formats.ts        formati e misure delle celle
    fonts.ts, lru.ts  caricamento del font, piccola cache
    types.ts          tipi condivisi tra motore e interfaccia
  scenes/             i cinque pezzi
    signal.ts         segnale
    type.ts           tipografia
    flow.ts           flusso
    solid.ts          solido
    voyage.ts         viaggio
    caption.ts        testata, barra di avanzamento, parole grandi
    index.ts          elenco dei pezzi e serie di caratteri
    types.ts          che cosa riceve una scena
  sources/            file dell'utente: immagini, video, modelli 3D
  export/             creazione dell'MP4 e download
  state/              valori iniziali, controlli, salvataggio
  lib/                scorciatoie, collegamento React e motore
tests/                test di motore e stato
public/               icona del sito
docs/                 questa documentazione
.github/workflows/    pubblicazione automatica
```

In radice: `avvia.command` (avvio su Mac), `vite.config.ts` (build e server), `package.json` (comandi e librerie).

## Come viaggiano i dati

```
pannelli  ->  App (stato del progetto)  ->  studio  ->  compose  ->  scena  ->  griglia  ->  canvas
                      |
                      +->  localStorage, preset .json
```

1. `App.tsx` tiene un oggetto `ProjectState`: pezzo, formato, parole, fps e le regolazioni di ogni pezzo.
2. Ogni modifica passa al motore con `studio.setState(state)` (vedi `lib/useStudio.ts`) e viene salvata in `localStorage`.
3. p5 chiama `tick()` a ogni fotogramma. Il tick fa avanzare il tempo `t`, un numero da 0 a 1 che rappresenta la posizione nel loop.
4. `compose()` moltiplica `t` per **cicli per loop**, svuota la griglia e chiama `render(grid, t, env)` della scena. In `env` ci sono parametri, seed, parole, rumore, serie di caratteri e l'eventuale file.
5. `Painter` in `atlas.ts` disegna la griglia sul canvas. Ogni carattere viene disegnato una volta e poi copiato.
6. La barra del tempo si iscrive con `studio.onTick` e si aggiorna senza ridisegnare React.

A parità di tempo, seed, parametri, parole e file il disegno è identico. Per questo anteprima ed export coincidono.

## Export

- **MP4:** `studio.exportMp4` fotografa lo stato, ferma l'anteprima e passa a `export/mp4.ts`. Per ogni fotogramma `i` disegna il tempo `i / totale` e lo consegna a Mediabunny, che lo codifica in H.264 con WebCodecs. Non è una registrazione dello schermo: un computer lento ci mette di più e il video resta uguale.
- **PNG:** ridisegna il momento corrente e salva il canvas.

## Stato e sicurezza dei dati

- `state/defaults.ts` contiene i valori iniziali e i limiti.
- `state/sanitize.ts` controlla tutto ciò che arriva da `localStorage` o da un preset e corregge i valori fuori scala.
- `state/storage.ts` usa la chiave `ascii-motion-v3`. Aumenta il numero se cambi i valori iniziali e vuoi che sostituiscano quelli già salvati nei browser.

## File dell'utente

`sources/index.ts` sceglie il lettore. Immagini e video diventano una luminosità per cella. I modelli 3D diventano punti e triangoli, che `solid.ts` disegna da sé; three serve a leggere il file.

## Build e pubblicazione

- `vite.config.ts` usa percorsi relativi (`base: './'`), così il sito funziona anche in una sottocartella di GitHub Pages. Un piccolo plugin impedisce a p5 di scaricare le traduzioni dei suoi messaggi d'errore.
- p5 viene scaricato dopo l'interfaccia; React sta in un file a parte.
- `.github/workflows/deploy.yml` parte a ogni push su `main` (o a mano da GitHub): `npm ci`, `npm test`, `npm run build`, poi pubblica `dist/`. Se un test fallisce, il sito non cambia.

## Test

`tests/engine.test.ts` controlla tra l'altro che ogni pezzo chiuda il loop, che parole strane non rompano il disegno e che i margini della griglia siano regolari. `tests/state.test.ts` controlla valori salvati e preset.
