// provvisorio
import { LETTERS_GLSL } from '../engine/letters'
import type { SystemDef } from '../engine/types'

const FRAG = `${LETTERS_GLSL}
in vec2 v_uv;
uniform float u_flow, u_pitch;
out vec4 color;
void main() {
  float inside = smoothstep(-.02, .02, scene(v_uv));
  color = vec4(cut(sin(centered(v_uv).y * u_pitch + inside * PI + u_flow)), 0., 0., 1.);
}`

export const interferenza: SystemDef = {
  id: 'interferenza',
  create({ gl, recipe, letters }) {
    const program = gl.program(FRAG)
    return {
      step() {},
      draw(plate, f) {
        gl.pass(program, plate, { ...letters.uniforms(), u_flow: f.flow % (Math.PI * 2), u_pitch: 200 - 160 * recipe.scale })
      },
    }
  },
}
