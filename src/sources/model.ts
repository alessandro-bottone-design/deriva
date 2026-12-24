// modelli 3d (.obj, .glb, .gltf): tutte le mesh unite, centrate e normalizzate.
// il disegno resta al rasterizzatore della scena, così l'export è esatto al fotogramma.
import type { Mesh as ThreeMesh, Object3D } from 'three'
import type { Source } from '.'

const MAX_FACES = 600_000

async function parse(file: File): Promise<Object3D> {
  if (/\.obj$/i.test(file.name)) {
    const { OBJLoader } = await import('three/addons/loaders/OBJLoader.js')
    return new OBJLoader().parse(await file.text())
  }
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js')
  const { LoadingManager } = await import('three')
  // un modello non può far scaricare niente dalla rete: valgono solo i dati che ha dentro
  let external = false
  const manager = new LoadingManager()
  manager.setURLModifier((url) => {
    if (/^(data|blob):/i.test(url)) return url
    external = true
    return 'data:,'
  })
  const missing = 'il modello usa file esterni: esporta un unico .glb'
  try {
    const gltf = await new GLTFLoader(manager).parseAsync(await file.arrayBuffer(), '')
    // una texture mancante non conta (si disegna solo la forma), la geometria sì
    return gltf.scene
  } catch (err) {
    console.warn(err)
    throw new Error(external ? missing : 'modello non leggibile: esporta un .glb senza compressione')
  }
}

export async function loadModel(file: File, name: string): Promise<Source> {
  const root = await parse(file)
  const { Vector3, Matrix4 } = await import('three')
  root.updateMatrixWorld(true)

  const points: number[] = []
  const faces: number[] = []
  const v = new Vector3()
  const instance = new Matrix4()
  root.traverse((node) => {
    const mesh = node as ThreeMesh & {
      isInstancedMesh?: boolean
      count?: number
      getMatrixAt?: (i: number, m: InstanceType<typeof Matrix4>) => void
    }
    if (!mesh.isMesh) return
    const position = mesh.geometry.getAttribute('position')
    if (!position) return
    const index = mesh.geometry.getIndex()
    const corners = index ? index.count : position.count
    const copies = mesh.isInstancedMesh ? mesh.count! : 1
    for (let c = 0; c < copies; c++) {
      if (faces.length / 3 + corners / 3 > MAX_FACES) throw new Error('modello troppo pesante: riduci le facce')
      if (mesh.isInstancedMesh) mesh.getMatrixAt!(c, instance)
      const base = points.length / 3
      for (let i = 0; i < position.count; i++) {
        mesh.getVertexPosition(i, v) // tiene conto di morph e scheletro
        if (mesh.isInstancedMesh) v.applyMatrix4(instance)
        v.applyMatrix4(mesh.matrixWorld)
        points.push(v.x, v.y, v.z)
      }
      for (let i = 0; i + 2 < corners; i += 3) {
        for (let k = 0; k < 3; k++) faces.push(base + (index ? index.getX(i + k) : i + k))
      }
    }
  })
  if (!faces.length) throw new Error('il modello non ha facce')
  const { positions } = normalise(points)
  return {
    kind: 'model',
    name,
    mesh: { positions, faces: Uint32Array.from(faces) },
    dispose() {
      root.traverse((node) => {
        const mesh = node as ThreeMesh
        if (!mesh.isMesh) return
        mesh.geometry.dispose()
        for (const m of [mesh.material].flat()) {
          for (const value of Object.values(m)) {
            const image = (value as { isTexture?: boolean; image?: { close?: () => void } } | null)
            if (image?.isTexture) image.image?.close?.()
          }
          m.dispose()
        }
      })
    },
  }
}

/** centra e adatta a una sfera di raggio 1.3 */
export function normalise(points: number[]): { positions: Float32Array } {
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < points.length; i++) {
    if (!Number.isFinite(points[i])) throw new Error('il modello contiene coordinate non valide')
    min[i % 3] = Math.min(min[i % 3], points[i])
    max[i % 3] = Math.max(max[i % 3], points[i])
  }
  let r = 0
  const centred = points.map((p, i) => p - (min[i % 3] + max[i % 3]) / 2)
  for (let i = 0; i < centred.length; i += 3) r = Math.max(r, Math.hypot(centred[i], centred[i + 1], centred[i + 2]))
  return { positions: Float32Array.from(centred, (p) => (p * 1.3) / (r || 1)) }
}
