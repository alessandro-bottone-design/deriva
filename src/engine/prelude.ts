// glsl comune: finisce in testa a ogni shader.
export const PRELUDE = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
const float PI = 3.14159265359;
const float TAU = 6.28318530718;
uniform vec2 u_size;

/** da uv 0..1 a coordinate centrate, con il lato corto lungo 1 */
vec2 centered(vec2 uv) { return (uv - .5) * u_size / min(u_size.x, u_size.y); }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }

/** soglia netta con il bordo sfumato di un solo pixel: 1 dove v > 0. solo nei fragment shader */
#define cut(v) clamp((v) / max(fwidth(v), 1e-6) + .5, 0., 1.)

// hash interi, stabili su ogni scheda
uvec3 hash3u(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
/** tre valori 0..1 da tre interi */
vec3 hash3(ivec3 p) { return vec3(hash3u(uvec3(p)) >> 8u) / 16777215.; }
float hash1(ivec3 p) { return hash3(p).x; }

/** rumore di gradiente 3d, circa -1..1. z è di solito il tempo */
float noise(vec3 p) {
  ivec3 i = ivec3(floor(p));
  vec3 f = fract(p);
  vec3 u = f * f * f * (f * (f * 6. - 15.) + 10.);
#define GRAD(o) dot(hash3(i + ivec3 o) * 2. - 1., f - vec3 o)
  return 1.4 * mix(
    mix(mix(GRAD((0, 0, 0)), GRAD((1, 0, 0)), u.x), mix(GRAD((0, 1, 0)), GRAD((1, 1, 0)), u.x), u.y),
    mix(mix(GRAD((0, 0, 1)), GRAD((1, 0, 1)), u.x), mix(GRAD((0, 1, 1)), GRAD((1, 1, 1)), u.x), u.y), u.z);
#undef GRAD
}
`
