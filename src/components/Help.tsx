import { CircleHelp } from 'lucide-react'
import { useState } from 'react'
import { Button } from './ui/button'
import { Dialog } from './ui/dialog'

const STEPS = [
  ['scegli il pezzo', 'sono cinque animazioni che tornano al punto di partenza senza scatti.'],
  ['scegli il formato', 'orizzontale, verticale o 4:5. l’anteprima è quello che esporti.'],
  ['regola', 'parole, cella, durata, caratteri e i parametri del pezzo. “variazione” cambia il seed.'],
  ['porta un tuo file', 'trascina immagine, video o modello 3d sulla pagina: lo disegna il pezzo solido.'],
  ['esporta', 'mp4 del pezzo, tutti i 15 video insieme o il png del fotogramma. per l’mp4 usa chrome o edge.'],
  ['conserva', '“salva” scarica un preset, “carica” lo riapre. le ultime impostazioni restano nel browser.'],
]

const KEYS = [
  ['spazio', 'pausa o riproduci'],
  ['r', 'variazione'],
  ['s', 'salva il png'],
  ['1 – 5', 'cambia pezzo'],
]

export function Help() {
  const [open, setOpen] = useState(false)
  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title="come si usa"
      description="motion graphics procedurali fatte di caratteri."
      trigger={
        <Button>
          <CircleHelp aria-hidden />
          aiuto
        </Button>
      }
    >
      <ol className="flex flex-col gap-2 p-3">
        {STEPS.map(([name, text], i) => (
          <li key={name} className="grid grid-cols-[32px_1fr] gap-1">
            <span className="text-muted tabular-nums">{String(i + 1).padStart(2, '0')}</span>
            <p>
              <b>{name}.</b> <span className="text-muted">{text}</span>
            </p>
          </li>
        ))}
      </ol>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 border-t border-line p-3 sm:grid-cols-4">
        {KEYS.map(([key, what]) => (
          <div key={key}>
            <dt>
              <kbd className="font-bold">{key}</kbd>
            </dt>
            <dd className="text-muted">{what}</dd>
          </div>
        ))}
      </dl>
    </Dialog>
  )
}
