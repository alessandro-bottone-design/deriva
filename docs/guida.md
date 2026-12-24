# Guida

I nomi scritti in **grassetto** sono quelli che leggi sullo schermo.

## La schermata

- A sinistra: l'elenco dei pezzi, **esporta** e **preset**.
- Al centro: la scelta del formato, l'anteprima e la barra del tempo.
- A destra: **parole**, **pezzo**, **griglia e tempo**, **file per solido**. La colonna scorre.
- In alto: lo stato (per esempio **pronto**, **esporto…**, **errore: …**) e il pulsante **aiuto**.

Sugli schermi stretti (meno di 1024 pixel) le colonne si impilano.

## Primi passi

1. Scegli un pezzo, con un clic o con i tasti da `1` a `5`.
2. Scegli il formato.
3. Scrivi le tue parole.
4. Regola.
5. Premi **mp4 di questo pezzo**.

## Scegliere pezzo e formato

Il numero accanto a ogni pezzo è anche il suo tasto. A destra del nome leggi la durata attuale.

Il formato si sceglie sopra l'anteprima: **16:9**, **9:16** o **4:5**. Accanto leggi le dimensioni in pixel e i fps scelti per l'export. L'anteprima ha le stesse proporzioni e la stessa griglia del file esportato.

## Barra del tempo

- Il pulsante con l'icona mette in pausa o riproduce.
- Trascina sul righello per scegliere un momento del loop. L'anteprima va in pausa.
- A destra leggi il secondo attuale e la durata totale.

Se nel sistema hai attivato la riduzione del movimento, il tool parte in pausa.

## Parole

Scrivi **una per riga**. Valgono per tutti i pezzi.

- Il tool le scrive in minuscolo.
- Toglie emoji e simboli che il font non ha (restano lettere latine, greche, cirilliche e la punteggiatura comune).
- Limiti: 2000 caratteri in tutto, 64 righe, 48 caratteri per riga.
- Con il campo vuoto ogni pezzo usa una parola di riserva, vicina al suo nome (per esempio `segnale` o `tipo`). Nel pannello **registro** di segnale compaiono i puntini.

Le parole iniziali sono `form`, `signal`, `noise`, `loop`, `code is design`.

| Pezzo | Come usa le parole |
|---|---|
| segnale | il riquadro grande cambia parola 8 volte per loop, quindi mostra al massimo le prime 8. Il pannello **registro** le ripete in piccolo |
| tipografia | una alla volta, con lo stesso tempo per ciascuna |
| flusso | una alla volta, emerge dalle curve e torna sotto |
| solido | scritta grande sullo sfondo, solo con **pavimento e sfondo** acceso |
| viaggio | nel tunnel, nel cielo del terreno e nel salto. Con molte righe non le vedi tutte |

## Pezzo: i parametri

La sezione **pezzo** cambia in base al pezzo scelto. I valori indicati sono quelli iniziali.

### 01 segnale

| Parametro | Valori | Iniziale | Effetto |
|---|---|---|---|
| **suddivisioni** | da 1 a 5 | 3 | quante volte lo spazio si divide in pannelli piccoli |
| **disturbo** | da 0 a 1 | 0.5 | righe che scattano di lato a ogni battuta. A 0 spento |
| **cambi di disposizione** | da 1 a 8 | 2 | quante disposizioni dei pannelli si alternano in un loop |

### 02 tipografia

| Parametro | Valori | Iniziale | Effetto |
|---|---|---|---|
| **transizione** | **misto**, **sciame**, **lamelle**, **pioggia** | misto | come una parola lascia il posto all'altra. **misto** le alterna |
| **dispersione** | da 0.1 a 2 | 0.9 | quanto si allontanano le lettere con **sciame** e **pioggia**. Con **lamelle** non ha effetto |
| **ripeti in verticale** | acceso, spento | acceso | ripete la parola per riempire i formati alti. Vale per le parole che stanno su una riga |

### 03 flusso

| Parametro | Valori | Iniziale | Effetto |
|---|---|---|---|
| **scala del campo** | da 0.4 a 3 | 1.2 | valori alti: forme più piccole e fitte |
| **deformazione** | da 0 a 2.5 | 1.1 | quanto si torcono le curve |
| **curve di livello** | da 3 a 18 | 8 | numero di linee |
| **parola in rilievo** | da 0 a 2 | 1.2 | quanto la parola spinge sulle curve attorno |

### 04 solido

| Parametro | Valori | Iniziale | Effetto |
|---|---|---|---|
| **solido** | **sequenza**, **toro**, **sfere**, **telaio**, **onda**, **ottaedro**, **cubo** | sequenza | una forma fissa oppure più forme che si trasformano |
| **forme nel loop** | da 2 a 6 | 3 | quante forme passano con **sequenza** |
| **grandezza** | da 0.5 a 1.5 | 1 | dimensione dell'oggetto o del modello 3D. Sulle immagini e sui video non ha effetto |
| **pavimento e sfondo** | acceso, spento | acceso | pavimento in prospettiva e parola sullo sfondo |

Quando carichi un file, **solido** e **forme nel loop** non hanno effetto.

### 05 viaggio

| Parametro | Valori | Iniziale | Effetto |
|---|---|---|---|
| **velocità di volo** | 1, 2, 3 | 1 | velocità di tunnel, terreno e salto |
| **torsione del tunnel** | da 0 a 3 | 1 | quanto si avvita il tunnel. Vale solo per il tunnel |
| **fase** | **tutte**, **tunnel**, **terreno**, **salto** | tutte | mostra le tre fasi di seguito o una sola per tutto il loop |

### ripristina

**ripristina** riporta il pezzo scelto ai valori iniziali: i suoi parametri e anche **cella in pixel**, **durata**, **cicli per loop**, **caratteri** e **seed**. Parole, formato e fps restano.

## Griglia e tempo

Ogni pezzo conserva i suoi valori.

| Comando | Valori | Cosa fa |
|---|---|---|
| **cella in pixel** | 8, 16, 24, 32 | altezza di un carattere. Iniziale 24. Con 8 hai più dettaglio e l'anteprima può rallentare |
| **durata** | da 2 a 30 s | lunghezza del loop e del video |
| **cicli per loop** | 1, 2, 3, 4 | quante volte l'animazione si ripete dentro la durata |
| **caratteri** | vedi sotto | la serie di segni usata per ombre e sfumature |
| **seed** | da 0 a 99999 | il numero che decide le scelte casuali. Stesso seed, stesso risultato. Iniziale 7 |
| **variazione** | pulsante | sorteggia un nuovo seed |

Il **seed** si conferma con Invio o uscendo dal campo.

### Le serie di caratteri

| Nome | Segni |
|---|---|
| classico | `.:-=+*#%@` |
| blocchi | `░▒▓█` |
| punti | `·∙•●` |
| codice | `.;=+x$&#@` |
| binario | `.01` |
| linee | `.-~=≡#` |

**caratteri** cambia tipografia, solido e il pulviscolo del tunnel di viaggio. In segnale e flusso non ha effetto.

### Dove si nota il seed

| Pezzo | Cosa cambia |
|---|---|
| segnale | disposizione e contenuto dei pannelli |
| tipografia | movimento delle lettere e ordine delle transizioni |
| flusso | forma del campo |
| solido | da quale forma parte la **sequenza**. Con una forma fissa o con un file non cambia niente |
| viaggio | il rilievo del terreno. Tunnel e salto restano uguali |

## File per solido

Trascina un file in un punto qualsiasi della pagina, oppure premi **scegli file**. Il tool passa al pezzo solido. Il pulsante **togli** torna alle forme.

Il file viene letto nel browser e non viene caricato su internet. Non finisce nel preset e devi sceglierlo di nuovo se ricarichi la pagina.

### Immagini

- Il tool la adatta allo schermo senza deformarla e ne aumenta il contrasto.
- Le zone trasparenti restano vuote e lasciano vedere lo sfondo.
- Un logo di un solo colore diventa una sagoma piena, anche se è nero.
- Una riga di scansione la attraversa due volte per loop.

Funzionano meglio i soggetti netti, con fondo trasparente.

### Video

- Il video intero occupa un loop: il tool lo accelera o lo rallenta per farlo stare nella **durata**. Se vuoi la velocità originale, imposta la durata uguale a quella del video (tra 2 e 30 s).
- Con **cicli per loop** a 2 il video passa due volte.
- L'audio viene ignorato.
- Se il browser non lo legge, convertilo in MP4.

### Modelli 3D (`.obj`, `.glb`, `.gltf`)

- Il modello viene centrato, ridimensionato e fa un giro per loop.
- Conta solo la forma: colori e texture vengono ignorati.
- Limite: 600.000 triangoli.
- Il file deve contenere tutto. Un `.gltf` che rimanda ad altri file con la geometria non si apre.
- La compressione non è supportata.

Da Blender esporta in glTF Binary (`.glb`) senza compressione.

## Esporta

Scegli **fotogrammi al secondo**: **30** o **60**. Vale per gli MP4.

| Pulsante | Risultato |
|---|---|
| **mp4 di questo pezzo** | un video del pezzo scelto, nel formato scelto |
| **tutti i 15 video** | cinque pezzi per tre formati |
| **png fotogramma** | l'immagine del momento che vedi |

- I video sono MP4 H.264, senza audio, lunghi quanto la **durata**. Partono sempre dall'inizio del loop.
- Per gli MP4 serve un browser Chromium con WebCodecs: usa Chrome o Edge.
- I nomi seguono questo schema: `01-segnale-1920x1080.mp4`, `02-tipografia-1080x1920.mp4`, `04-solido-1080x1350.png`.
- Con **tutti i 15 video** Chrome ed Edge ti chiedono una cartella. I file con lo stesso nome vengono sovrascritti. Dove la scelta della cartella non esiste, i file si scaricano uno per volta e il browser può chiederti il permesso per i download multipli.
- Ogni video usa le regolazioni del suo pezzo, più le parole e i fps attuali.
- Durante l'export i comandi sono bloccati. **annulla** ferma il lavoro; i video già salvati restano.

## Preset

- **salva** scarica un file `preset-….json` con parole, formato, fps, pezzo scelto e regolazioni di tutti e cinque i pezzi.
- **carica** lo riapre. Il file deve pesare meno di 1 MB.

Il browser ricorda anche da solo le ultime impostazioni. La versione online e quella sul tuo computer hanno memorie separate: per passare da una all'altra usa un preset.

## Scorciatoie da tastiera

| Tasto | Azione |
|---|---|
| `spazio` | pausa o riproduci |
| `r` | variazione |
| `s` | salva il png |
| `1` – `5` | cambia pezzo |

Le scorciatoie si fermano mentre scrivi in un campo, usi un menu, hai aperta la finestra **aiuto** o stai esportando. Se hai appena cliccato un pulsante, `spazio` preme di nuovo quel pulsante: clicca in un punto vuoto e riprova.

## Problemi comuni

| Cosa succede | Cosa fare |
|---|---|
| Pagina vuota dopo il doppio clic su `index.html` | usa `avvia.command`, `npm run dev` o la versione online |
| `avvia.command` scrive che serve node.js | installalo da https://nodejs.org e riprova |
| `avvia.command` scrive che la porta è occupata | un altro programma usa la porta 8137: chiudilo |
| Il Mac non lascia aprire `avvia.command` | autorizzalo da Impostazioni di Sistema, Privacy e sicurezza. Se mancano i permessi, scrivi `chmod +x avvia.command` nel Terminale, dentro la cartella del progetto |
| **errore: questo browser non ha webcodecs: apri il tool in chrome** | usa Chrome o Edge |
| **errore: formato non supportato** | usa un'immagine, un video, `.obj`, `.glb` o `.gltf` |
| **errore: il modello usa file esterni** | esporta un unico `.glb` |
| **errore: modello non leggibile** | esporta un `.glb` senza compressione |
| **errore: modello troppo pesante** | riduci le facce (in Blender: modificatore Decimate) |
| **errore: video non leggibile** | convertilo in MP4 |
| **errore: preset non valido** | il file non è un preset di questo tool o pesa più di 1 MB |
| L'anteprima va a scatti | aumenta la **cella in pixel** |
