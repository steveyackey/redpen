// Made from templates/blood-ui. Changes in static/blood-ui are lost.
// Runs inside the frame of a block, beside the browser files of Blood UI.
import * as render from './render.js'

// Draw with Canvas 2D. With WebGPU, a block stays empty when the browser loses the graphics device.
Object.defineProperty(navigator, 'gpu', { value: undefined })

export const load = (path) => render.load(path === 'surface.wasm' ? new URL('blocks.wasm?0f8e3a1fdd', import.meta.url) : path)

/** Opens the block that the page asks for. They are all in one file. */
export function openBlock(wasm, width, height, reduced) {
  const name = new TextEncoder().encode(document.body.dataset.block)
  const at = wasm.blood_alloc(name.length, 16)
  new Uint8Array(wasm.memory.buffer, at, name.length).set(name)
  const handle = wasm.open_block(at, name.length, width, height, reduced)
  wasm.blood_free(at, name.length)
  if (!handle) throw Error(`There is no block "${document.body.dataset.block}"`)
  document.getElementById('waiting').remove()
  return handle
}

/** Blood UI's own drawing, and its triangles, which it hands over but does not draw in a browser. */
export async function renderer(back, fail, overlay) {
  const [kind, draw, destroy] = await render.renderer(back, fail, overlay)
  const triangles = trianglesAbove(document.getElementById('back'))
  return [kind, (frame, width, height, scale, targets) => {
    for (const text of frame.runs) if (!text.roomy) makeRoom(text)
    triangles(frame, width, height, scale)
    return draw(frame, width, height, scale, targets)
  }, destroy]
}

/** Blood UI guesses how wide a text is, and would cut off its last letter when the font is wider. */
function makeRoom(text) {
  const room = text.size + text.w / 8
  text.x -= room * text.align / 2
  text.w += room
  text.roomy = true
}

const VERTEX = `#version 300 es
in vec2 p; in vec4 ink; in vec4 clip; in float r; uniform vec2 size; out vec2 at; out vec4 c; flat out vec4 k; flat out float rr;
void main() { at = p; c = ink; k = clip; rr = r; gl_Position = vec4(p / size * vec2(2, -2) + vec2(-1, 1), 0, 1); }`
// Cut to a box with round corners, and from linear light to sRGB.
const FRAGMENT = `#version 300 es
precision highp float; in vec2 at; in vec4 c; flat in vec4 k; flat in float rr; out vec4 o;
void main() {
  vec2 q = abs(at - k.xy - k.zw * .5) - k.zw * .5 + rr;
  float inside = clamp(.5 - length(max(q, 0.)) - min(max(q.x, q.y), 0.) + rr, 0., 1.);
  if (c.a <= 0. || inside <= 0.) discard;
  vec3 l = max(c.rgb / c.a, 0.);
  vec3 s = mix(l * 12.92, 1.055 * pow(l, vec3(1. / 2.4)) - .055, step(.0031308, l));
  o = vec4(s, 1) * c.a * inside;
}`

/** The number in 16 bits. */
const half = (bits) => {
  const power = bits >> 10 & 31, rest = bits & 1023, sign = bits & 32768 ? -1 : 1
  return power ? sign * (1024 + rest) * 2 ** (power - 25) : sign * rest * 2 ** -24
}

function trianglesAbove(shapes) {
  let gl, size, canvas
  const open = () => {
    canvas = document.createElement('canvas')
    canvas.setAttribute('aria-hidden', 'true')
    shapes.after(canvas)
    gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: true })
    if (!gl) throw Error('This block needs WebGL 2, which this browser does not have')
    const program = gl.createProgram()
    for (const [kind, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
      const shader = gl.createShader(kind)
      gl.shaderSource(shader, text)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
    }
    gl.linkProgram(program)
    gl.useProgram(program)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    let offset = 0
    for (const [name, count] of [['p', 2], ['ink', 4], ['clip', 4], ['r', 1]]) {
      const at = gl.getAttribLocation(program, name)
      gl.enableVertexAttribArray(at)
      gl.vertexAttribPointer(at, count, gl.FLOAT, false, 44, offset)
      offset += count * 4
    }
    size = gl.getUniformLocation(program, 'size')
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  }
  return (frame, width, height, scale) => {
    const count = frame.triCount
    if (!count && !gl) return
    if (!gl) open()
    canvas.width = Math.round(width * scale)
    canvas.height = Math.round(height * scale)
    gl.viewport(0, 0, canvas.width, canvas.height)
    if (!count) return
    const from = new DataView(frame.tris.buffer, frame.tris.byteOffset, count * 64)
    const clips = frame.clipCount ? new DataView(frame.clips.buffer, frame.clips.byteOffset, frame.clipCount * 32) : null
    const data = new Float32Array(count * 33)
    let to = 0
    for (let i = 0; i < count * 64; i += 64) {
      const slot = from.getUint32(i + 48, true), at = (slot & 0xffff) * 32
      const clip = slot !== 0xffffffff && at < frame.clipCount * 32 ? [0, 4, 8, 12, 16].map((k) => clips.getFloat32(at + k, true)) : [-1e4, -1e4, 2e4, 2e4, 0]
      for (let corner = i; corner < i + 24; corner += 8) {
        data[to++] = from.getFloat32(corner, true)
        data[to++] = from.getFloat32(corner + 4, true)
        for (let k = 0; k < 8; k += 2) data[to++] = half(from.getUint16(corner + 24 + k, true))
        data.set(clip, to)
        to += 5
      }
    }
    gl.uniform2f(size, width, height)
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW)
    gl.drawArrays(gl.TRIANGLES, 0, count * 3)
  }
}
