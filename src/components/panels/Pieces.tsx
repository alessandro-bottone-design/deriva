import type { ProjectState, SceneId, SceneMeta } from '../../engine/types'

/** I quattro pezzi come indice di un catalogo: il numero è anche il tasto. */
export function Pieces({ scenes, state, onPick }: { scenes: readonly SceneMeta[]; state: ProjectState; onPick: (id: SceneId) => void }) {
  return (
    <ol className="p-1">
      {scenes.map((s, i) => (
        <li key={s.id} className="border-b border-line last:border-b-0">
          <button
            type="button"
            aria-current={state.scene === s.id}
            aria-keyshortcuts={String(i + 1)}
            onClick={() => onPick(s.id)}
            className="flex h-7 w-full items-center gap-2 px-2 text-left hover:bg-surface aria-[current=true]:bg-fg aria-[current=true]:text-bg"
          >
            <span className="text-xl font-bold tabular-nums">{String(i + 1).padStart(2, '0')}</span>
            <span className="flex-1 truncate text-sm">{s.name}</span>
            <span className="tabular-nums">{state.scenes[s.id].duration}s</span>
          </button>
        </li>
      ))}
    </ol>
  )
}
