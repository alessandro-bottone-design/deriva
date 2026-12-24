# ASCII MOTION

Tool per motion in ASCII art, tutto procedurale. Cinque pezzi in loop, tre formati.

## Avvio
Doppio clic su `avvia.command` (serve Chrome). In alternativa:

    python3 -m http.server 8137 --bind 127.0.0.1

poi apri http://localhost:8137

## Pezzi
| Tasto | Pezzo | Cosa fa |
|---|---|---|
| 1 | SIGNAL | terminale brutalista a pannelli |
| 2 | TYPE | parole giganti che si compongono e si disfano |
| 3 | FLOW | curve di livello organiche, con la parola in rilievo |
| 4 | SOLID | solidi 3D in morphing, oppure un tuo file (immagine, video, .obj) |
| 5 | VOYAGE | tunnel, terreno, salto tra le parole |

Scorciatoie: `spazio` play/pausa, `R` variazione, `S` PNG.

## Export
MP4 H.264, 30 o 60 fps, nei formati 1920×1080, 1080×1920, 1080×1350.
"Tutti" produce 15 file e chiede in quale cartella salvarli.
Tieni la scheda in primo piano mentre esporta.

## Aggiungere un pezzo
Crea `js/scenes/nome.js` che esporta `{ id, name, duration, cell, params, render(grid, t, env) }`
e aggiungilo a `SCENES` in `js/ui.js`. `t` va da 0 a 1: perché il loop chiuda,
usa solo movimenti che tornano al punto di partenza.
