# Architettura

React disegna l'interfaccia. Un motore separato disegna l'animazione su un canvas. I pezzi scrivono numeri da 0 a 3 in un'immagine a bassa risoluzione e non sanno niente di canvas, colori o React.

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
    panels/           sezioni laterali (pezzi, palette, soggetto, parametri, movimento, export, preset)
    ui/               pulsante, cursore, menu, interruttore, finestra
  engine/             motore
    types.ts          contratto tra motore e interfaccia
    studio.ts         ciclo di disegno, export, file caricati
    compose.ts        chiama il pezzo al tempo giusto
    raster.ts         immagine a indici di colore e ingrandimento sul canvas
    palette.ts        le sei palette
    formats.ts        formati e misure del pixel
    textmask.ts       trasforma le parole in celle piene o vuote
    words.ts          pulisce le parole
    noise.ts          caso e rumore ripetibili
    fonts.ts, lru.ts  caricamento del font, piccola cache
  scenes/             i quattro pezzi
    moire.ts          moiré (con mf-patterns.ts e mf-util.ts)
    fasce.ts          fasce
    glifi.ts          glifi (con gm-glyphs.ts, le tessere 8 x 8)
    mosaico.ts        mosaico (con gm-ornaments.ts)
    gm-bits.ts        disegno delle tessere
    gm-field.ts       campo di rumore quando il soggetto è "nessuno"
    index.ts          elenco di pezzi, forme e soggetti
    types.ts          che cosa riceve un pezzo
  subject/            il soggetto comune: forme, modelli 3D, parole
  sources/            file dell'utente: immagini, video, modelli 3D
  export/             creazione dell'MP4 e download
  state/              valori iniziali, controlli, salvataggio
  lib/                scorciatoie, collegamento tra React e motore
tests/                test di motore e stato
public/               icona del sito
docs/                 questa documentazione
.github/workflows/    pubblicazione automatica
```

In radice: `avvia.command` (avvio su Mac), `vite.config.ts` (build e server), `package.json` (comandi e librerie).

## Come viaggiano i dati

```
pannelli -> App (stato) -> studio -> compose -> pezzo -> raster -> canvas
               |                                  |
               +-> localStorage, preset .json     +-> env.subject() -> subject/
```

1. `App.tsx` tiene un oggetto `ProjectState`: pezzo, formato, palette, parole, fps e le regolazioni di ogni pezzo.
2. Ogni modifica passa al motore con `studio.setState(state)` (vedi `lib/useStudio.ts`) e viene salvata in `localStorage`.
3. p5 chiama `tick()` a ogni fotogramma, che fa avanzare `t`, la posizione nel loop da 0 a 1.
4. `compose()` rende `t` a gradini se il movimento è a scatti, lo moltiplica per **cicli per loop**, svuota il raster e chiama `render(raster, t, env)` del pezzo.
5. Il pezzo chiede il soggetto con `env.subject(cols, rows)` e riceve una luminosità per cella: da 0 a 1, oppure -1 dove non c'è niente.
6. `paint()` in `raster.ts` sostituisce gli indici con i colori della palette e ingrandisce l'immagine senza smussatura.
7. La barra del tempo si iscrive con `studio.onTick` e si aggiorna senza ridisegnare React.

Un fotogramma dipende solo da tempo, seed, parametri, parole e file. Per questo anteprima ed export coincidono.

## Il raster

Un punto del raster è un quadrato di lato `dot` pixel. Ogni pezzo decide `dot` a partire dal **pixel** scelto:

| Pezzo | `dot` |
|---|---|
| moiré | pixel |
| glifi, fasce | pixel / 4 |
| mosaico | pixel / 8 |

I valori del raster sono indici di palette: 0 fondo, 1 inchiostro, 2 medio, 3 chiaro.

## Export

- **MP4:** `studio.exportMp4` fotografa lo stato, ferma l'anteprima e passa a `export/mp4.ts`. Per ogni fotogramma `i` disegna il tempo `i / totale` e lo consegna a Mediabunny, che lo codifica in H.264 con WebCodecs. Un computer lento ci mette di più, ma il video è lo stesso.
- **PNG:** ridisegna il momento corrente su un canvas a parte, ingrandito di 1, 2 o 4 volte.
- **Serie:** sei PNG con seed consecutivi.

Video e serie mostrano l'avanzamento e si possono annullare con un `AbortSignal`.

## Stato e sicurezza dei dati

- `state/defaults.ts`: valori iniziali e limiti.
- `state/sanitize.ts`: controlla tutto ciò che arriva da `localStorage` o da un preset e corregge i valori fuori scala.
- `state/storage.ts`: salva con la chiave `ascii-motion-v4`. Aumenta il numero se cambi i valori iniziali e vuoi che sostituiscano quelli già nei browser.

## File dell'utente

`sources/index.ts` sceglie il lettore. `media.ts` riduce immagini e video a una luminosità per cella e toglie il fondo a tinta unita. `model.ts` legge i modelli con three e li riduce a punti e triangoli, che `subject/mesh.ts` disegna da sé. Un modello non può scaricare niente dalla rete.

## Build e pubblicazione

- `vite.config.ts` usa percorsi relativi (`base: './'`), così il sito funziona anche in una sottocartella di GitHub Pages. Un piccolo plugin impedisce a p5 di scaricare le traduzioni dei suoi messaggi.
- p5 viene scaricato dopo l'interfaccia; React sta in un file a parte.
- `.github/workflows/deploy.yml` parte a ogni push su `main` (o a mano da GitHub): `npm ci`, `npm test`, `npm run build`, poi pubblica `dist/`. Se un test fallisce, il sito non cambia.

## Test

`tests/engine.test.ts` controlla tra l'altro che ogni pezzo chiuda il loop, sia deterministico e regga formati, pixel e parole difficili. `tests/state.test.ts` controlla valori salvati e preset.
