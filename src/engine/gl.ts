// strato sottile su webgl2: programmi, texture su cui si disegna, passate a tutto campo.
import { PRELUDE } from './prelude'

export interface Target {
  readonly texture: WebGLTexture
  readonly buffer: WebGLFramebuffer
  readonly width: number
  readonly height: number
}

/** due texture gemelle: si legge da una e si scrive nell'altra */
export interface Pair {
  readonly read: Target
  readonly write: Target
  swap(): void
}

export interface TargetOptions {
  /** 8 = 0..1 a 8 bit, 16 = virgola mobile, 32 = virgola mobile piena (solo filtro nearest) */
  bits?: 8 | 16 | 32
  /** canali: 1, 2 o 4 */
  channels?: 1 | 2 | 4
  filter?: 'nearest' | 'linear'
  wrap?: 'clamp' | 'repeat'
  /** livelli ridotti: vanno ricalcolati con gl.mipmap() */
  mipmaps?: boolean
  data?: ArrayBufferView | null
}

export type UniformValue = number | boolean | readonly number[] | Float32Array | Int32Array | Target | Pair | WebGLTexture
export type Uniforms = Record<string, UniformValue>

export interface Program {
  readonly handle: WebGLProgram
  /** attiva il programma e imposta gli uniform; quelli sconosciuti si ignorano */
  use(uniforms: Uniforms): void
}

interface Slot {
  location: WebGLUniformLocation
  type: number
  size: number
  unit: number
}

const VERT = `#version 300 es
out vec2 v_uv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  v_uv = p;
  gl_Position = vec4(p * 2. - 1., 0., 1.);
}`

/** cose che valgono per tutto il contesto: programmi già compilati, vao vuoto */
interface Shared {
  programs: Map<string, Program>
  vao: WebGLVertexArrayObject
}

export class Gl {
  readonly raw: WebGL2RenderingContext
  private shared: Shared
  private trash: (() => void)[] = []

  constructor(source: HTMLCanvasElement | OffscreenCanvas | Gl) {
    if (source instanceof Gl) {
      this.raw = source.raw
      this.shared = source.shared
      return
    }
    const raw = source.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    }) as WebGL2RenderingContext | null
    if (!raw) throw new Error('questo browser non ha webgl2')
    if (!raw.getExtension('EXT_color_buffer_float') && !raw.getExtension('EXT_color_buffer_half_float'))
      throw new Error('questa scheda grafica non può disegnare in virgola mobile')
    this.raw = raw
    this.shared = { programs: new Map(), vao: raw.createVertexArray()! }
  }

  /** un figlio che condivide i programmi e libera insieme tutte le proprie texture con dispose() */
  scope(): Gl {
    return new Gl(this)
  }

  /** da chiamare per liberare a mano ciò che si crea con gl.raw */
  onDispose(fn: () => void): void {
    this.trash.push(fn)
  }

  dispose(): void {
    this.trash.splice(0).forEach((fn) => fn())
  }

  /**
   * compila un programma, o lo riusa se il sorgente è identico: tenere i sorgenti costanti
   * e passare i parametri come uniform. `frag` senza #version: il preludio (prelude.ts) si aggiunge da solo.
   * `vert` è facoltativo: di base una passata a tutto campo con v_uv.
   */
  program(frag: string, vert?: string): Program {
    const g = this.raw
    const key = `${vert ?? ''}\u0000${frag}`
    const ready = this.shared.programs.get(key)
    if (ready) return ready

    const compile = (type: number, text: string) => {
      const s = g.createShader(type)!
      g.shaderSource(s, text)
      g.compileShader(s)
      if (!g.getShaderParameter(s, g.COMPILE_STATUS) && !g.isContextLost()) {
        const log = g.getShaderInfoLog(s) ?? ''
        const line = Number(/ERROR: \d+:(\d+)/.exec(log)?.[1] ?? 0)
        const near = text.split('\n').slice(Math.max(0, line - 3), line + 2).join('\n')
        throw new Error(`shader: ${log}\n${near}`)
      }
      return s
    }
    const handle = g.createProgram()!
    const vs = compile(g.VERTEX_SHADER, vert ? PRELUDE + vert : VERT)
    const fs = compile(g.FRAGMENT_SHADER, PRELUDE + frag)
    g.attachShader(handle, vs)
    g.attachShader(handle, fs)
    g.linkProgram(handle)
    if (!g.getProgramParameter(handle, g.LINK_STATUS) && !g.isContextLost()) throw new Error(`shader: ${g.getProgramInfoLog(handle)}`)
    g.deleteShader(vs)
    g.deleteShader(fs)

    const slots = new Map<string, Slot>()
    let unit = 0
    const count = (g.getProgramParameter(handle, g.ACTIVE_UNIFORMS) as number) ?? 0
    for (let i = 0; i < count; i++) {
      const info = g.getActiveUniform(handle, i)!
      const location = g.getUniformLocation(handle, info.name)
      if (!location) continue
      const sampler = info.type === g.SAMPLER_2D
      slots.set(info.name.replace(/\[0\]$/, ''), { location, type: info.type, size: info.size, unit: sampler ? unit++ : -1 })
    }

    const program: Program = {
      handle,
      use: (uniforms) => {
        g.useProgram(handle)
        for (const name in uniforms) {
          const slot = slots.get(name)
          if (slot) this.setUniform(slot, uniforms[name], name)
        }
      },
    }
    this.shared.programs.set(key, program)
    return program
  }

  private setUniform({ location: l, type, size, unit }: Slot, value: UniformValue, name: string): void {
    const g = this.raw
    if (type === g.SAMPLER_2D) {
      const v = value as Target | Pair | WebGLTexture
      const texture = 'read' in v ? v.read.texture : 'texture' in v ? v.texture : v
      g.activeTexture(g.TEXTURE0 + unit)
      g.bindTexture(g.TEXTURE_2D, texture)
      g.uniform1i(l, unit)
      return
    }
    const list = typeof value === 'number' || typeof value === 'boolean' ? [Number(value)] : (value as ArrayLike<number>)
    switch (type) {
      case g.FLOAT:
        return size > 1 ? g.uniform1fv(l, list as number[]) : g.uniform1f(l, list[0])
      case g.FLOAT_VEC2:
        return g.uniform2fv(l, list as number[])
      case g.FLOAT_VEC3:
        return g.uniform3fv(l, list as number[])
      case g.FLOAT_VEC4:
        return g.uniform4fv(l, list as number[])
      case g.INT:
      case g.BOOL:
        return size > 1 ? g.uniform1iv(l, list as number[]) : g.uniform1i(l, list[0])
      case g.INT_VEC2:
        return g.uniform2iv(l, list as number[])
      case g.FLOAT_MAT2:
        return g.uniformMatrix2fv(l, false, list as number[])
      case g.FLOAT_MAT3:
        return g.uniformMatrix3fv(l, false, list as number[])
      default:
        throw new Error(`uniform ${name}: tipo non previsto`)
    }
  }

  target(width: number, height: number, opts: TargetOptions = {}): Target {
    const g = this.raw
    const { bits = 8, channels = 4, filter = 'linear', wrap = 'clamp', mipmaps = false, data = null } = opts
    const formats = {
      8: { 1: g.R8, 2: g.RG8, 4: g.RGBA8 },
      16: { 1: g.R16F, 2: g.RG16F, 4: g.RGBA16F },
      32: { 1: g.R32F, 2: g.RG32F, 4: g.RGBA32F },
    } as const
    const format = { 1: g.RED, 2: g.RG, 4: g.RGBA }[channels]
    const type = bits === 8 ? g.UNSIGNED_BYTE : g.FLOAT
    const near = filter === 'nearest' || bits === 32
    const texture = g.createTexture()!
    g.activeTexture(g.TEXTURE0)
    g.bindTexture(g.TEXTURE_2D, texture)
    g.pixelStorei(g.UNPACK_ALIGNMENT, 1)
    g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false)
    g.texImage2D(g.TEXTURE_2D, 0, formats[bits][channels], width, height, 0, format, type, data)
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, near ? g.NEAREST : g.LINEAR)
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, mipmaps ? (near ? g.NEAREST_MIPMAP_NEAREST : g.LINEAR_MIPMAP_LINEAR) : near ? g.NEAREST : g.LINEAR)
    const edge = wrap === 'repeat' ? g.REPEAT : g.CLAMP_TO_EDGE
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, edge)
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, edge)
    if (mipmaps) g.generateMipmap(g.TEXTURE_2D)
    const buffer = g.createFramebuffer()!
    g.bindFramebuffer(g.FRAMEBUFFER, buffer)
    g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, texture, 0)
    this.onDispose(() => {
      g.deleteFramebuffer(buffer)
      g.deleteTexture(texture)
    })
    return { texture, buffer, width, height }
  }

  pair(width: number, height: number, opts: TargetOptions = {}): Pair {
    let read = this.target(width, height, opts)
    let write = this.target(width, height, opts)
    return {
      get read() {
        return read
      },
      get write() {
        return write
      },
      swap() {
        ;[read, write] = [write, read]
      },
    }
  }

  /** collega il bersaglio (null = canvas) e imposta l'area di disegno */
  bind(target: Target | null): void {
    const g = this.raw
    g.bindFramebuffer(g.FRAMEBUFFER, target?.buffer ?? null)
    g.viewport(0, 0, target?.width ?? g.drawingBufferWidth, target?.height ?? g.drawingBufferHeight)
  }

  /**
   * una passata a tutto campo. aggiunge da sola u_size = [larghezza, altezza] del bersaglio.
   * con un Pair scrive in write e poi scambia.
   */
  pass(program: Program, target: Target | Pair | null, uniforms: Uniforms = {}): void {
    const g = this.raw
    const into = target && 'read' in target ? target.write : target
    this.bind(into)
    program.use({ u_size: [into?.width ?? g.drawingBufferWidth, into?.height ?? g.drawingBufferHeight], ...uniforms })
    g.disable(g.BLEND)
    g.bindVertexArray(this.shared.vao)
    g.drawArrays(g.TRIANGLES, 0, 3)
    if (target && 'read' in target) target.swap()
  }

  clear(target: Target | null, r = 0, g = 0, b = 0, a = 1): void {
    this.bind(target)
    this.raw.clearColor(r, g, b, a)
    this.raw.clear(this.raw.COLOR_BUFFER_BIT)
  }

  mipmap(target: Target): void {
    this.raw.activeTexture(this.raw.TEXTURE0)
    this.raw.bindTexture(this.raw.TEXTURE_2D, target.texture)
    this.raw.generateMipmap(this.raw.TEXTURE_2D)
  }
}
