# ascii motion

Uno strumento web per fare motion graphics fatte di pixel, tessere e barre. Il codice calcola ogni fotogramma: scegli uno dei quattro pezzi, un soggetto e una palette, poi scarichi un video MP4 che torna al punto di partenza senza scatti, oppure un poster in PNG.

**Online:** https://alessandro-bottone-design.github.io/ascii-motion/ (il sito pubblica il ramo `main`).

![L'interfaccia: a sinistra i pezzi e l'export, al centro l'anteprima, a destra le regolazioni](docs/immagini/interfaccia.png)

![I quattro pezzi in formato 4:5: moiré, glifi, fasce, mosaico](docs/immagini/pezzi.png)

## Cosa fa

| Tasto | Pezzo | Cosa vedi |
|---|---|---|
| 1 | moiré | scacchiere, anelli e righe che interferiscono, in un manifesto con il margine |
| 2 | glifi | il soggetto ricostruito con tessere di lettere e trame, con un bordo frastagliato |
| 3 | fasce | barrette orizzontali, interferenze, strappi e colature |
| 4 | mosaico | un retino di tessere ornamentali, oppure una griglia di quadratini che scorre |

- Soggetti: nessuno, una forma generata, le tue parole o un tuo file (immagine, video, `.obj`, `.glb`, `.gltf`).
- Palette: sei, tutte a colori piatti.
- Formati: 16:9 (1920 × 1080), 9:16 (1080 × 1920), 4:5 (1080 × 1350).
- Export: MP4 a 30 o 60 fps senza audio, PNG a 1x, 2x e 4x, serie di 6 varianti.
- I file che carichi restano sul tuo computer.

## Come si usa

Online non devi installare niente. Per esportare gli MP4 serve un browser Chromium con WebCodecs: usa Chrome o Edge.

### Sul tuo computer

Ti serve [Node.js](https://nodejs.org) 22.12 o più recente.

**Mac:** doppio clic su `avvia.command`. La prima volta installa quello che manca, poi apre il tool nel browser (Chrome, se è installato). Per spegnerlo chiudi la finestra del Terminale.

**Da terminale**, su qualsiasi sistema:

```sh
npm install
npm run dev
```

Poi apri l'indirizzo che compare (di solito http://localhost:8137).

> Il doppio clic su `index.html` non funziona: il browser blocca i moduli JavaScript aperti come file e vedi una pagina vuota.

### Comandi per chi modifica il codice

| Comando | Cosa fa |
|---|---|
| `npm run dev` | server locale che si aggiorna mentre modifichi |
| `npm test` | esegue i test |
| `npm run typecheck` | controlla i tipi |
| `npm run build` | controlla i tipi e crea il sito in `dist/` |
| `npm run preview` | mostra la versione creata da `build` |

A ogni push sul ramo `main`, GitHub Actions esegue test e build e pubblica il sito su GitHub Pages.

## Versioni

Questa è la versione 3. La versione 2, con cinque pezzi fatti di caratteri, resta nel tag git `v2`.

## Documentazione

- [Guida](docs/guida.md): comandi, soggetti, export, problemi comuni.
- [Architettura](docs/architettura.md): cartelle e percorso dei dati.
- [Aggiungere un pezzo](docs/nuovo-pezzo.md): un esempio passo per passo.

## Licenze

Il codice di questo progetto non ha una licenza open source: **tutti i diritti riservati**.

Il font JetBrains Mono è distribuito con licenza SIL Open Font License 1.1 (OFL).

Librerie principali, ognuna con la sua licenza:

| Libreria | A cosa serve | Licenza |
|---|---|---|
| React, React DOM | interfaccia | MIT |
| p5 | canvas e ciclo di disegno | LGPL-2.1 |
| three | lettura dei modelli 3D | MIT |
| Mediabunny | creazione dell'MP4 | MPL-2.0 |
| Motion | transizioni dell'interfaccia | MIT |
| Radix UI | cursori, menu, finestre | MIT |
| Tailwind CSS, tailwind-merge | stili | MIT |
| class-variance-authority | varianti dei componenti | Apache-2.0 |
| clsx | classi CSS | MIT |
| Lucide | icone | ISC |
| Vite, Vitest | sviluppo, build, test | MIT |
| TypeScript | controllo dei tipi | Apache-2.0 |
