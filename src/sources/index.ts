// file dell'utente per il pezzo "solido": immagine, video o modello 3d.
import type { SceneSource } from '../scenes/types'
import { loadImage, loadVideo } from './media'
import { loadModel } from './model'

export type Source = SceneSource & { dispose(): void } & (
    | { kind: 'image' | 'model' }
    | { kind: 'video'; seek(t: number): Promise<void> }
  )

export async function loadSource(file: File): Promise<Source> {
  const name = file.name.replace(/\.[^.]+$/, '')
  if (/\.(obj|glb|gltf)$/i.test(file.name)) return loadModel(file, name)
  if (file.type.startsWith('image/')) return loadImage(file, name)
  if (file.type.startsWith('video/')) return loadVideo(file, name)
  throw new Error(`formato non supportato: ${file.name.toLocaleLowerCase('it')}`)
}
