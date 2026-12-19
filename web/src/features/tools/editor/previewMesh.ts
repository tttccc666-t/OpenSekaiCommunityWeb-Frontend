// SPDX-License-Identifier: AGPL-3.0-only
// Texture quads, ordered like ChartMaker's OpenGL draw list. A single shared
// transparent target is composited between the stage and HUD layers.
import type { Ctx, Stage } from './stage';
export type QuadPainter = (
  c: Ctx,
  img: HTMLImageElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  left: number,
  right: number,
  y: number,
  leftEnd: number,
  rightEnd: number,
  ey: number,
) => void;
const vertex = `#version 300 es
layout(location=0) in vec4 vertex;
layout(location=1) in float opacity;
uniform vec2 windowSize;
out vec2 uv;
out float alpha;
void main(){
  gl_Position=vec4(vertex.xy/windowSize*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
  uv=vertex.zw;
  alpha=opacity;
}`;
const fragment = `#version 300 es
precision highp float;
uniform sampler2D bitmap;
in vec2 uv;
in float alpha;
out vec4 color;
void main(){
  color=texture(bitmap,uv)*alpha;
}`;
function gpu(surface: HTMLCanvasElement) {
  const gl = surface.getContext('webgl2', {
    antialias: false,
    depth: false,
    stencil: false,
    alpha: true,
    premultipliedAlpha: true,
  });
  if (!gl) return;
  const shader = gl.createProgram();
  if (!shader) return;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const stage = gl.createShader(type);
    if (!stage) {
      gl.deleteProgram(shader);
      return;
    }
    gl.shaderSource(stage, source);
    gl.compileShader(stage);
    gl.attachShader(shader, stage);
    gl.deleteShader(stage);
  }
  gl.linkProgram(shader);
  if (!gl.getProgramParameter(shader, gl.LINK_STATUS)) {
    gl.deleteProgram(shader);
    return;
  }
  gl.useProgram(shader);
  const size = gl.getUniformLocation(shader, 'windowSize');
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const buffer = gl.createBuffer();
  const batch = new Float32Array(30 * 256);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, batch.byteLength, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 20, 0);
  gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 20, 16);
  const textures = new Map<HTMLImageElement, WebGLTexture>();
  let current: HTMLImageElement | undefined;
  let count = 0;
  function flush() {
    if (!count) return;
    gl!.bufferSubData(gl!.ARRAY_BUFFER, 0, batch, 0, count);
    gl!.drawArrays(gl!.TRIANGLES, 0, count / 5);
    count = 0;
  }
  function push(x: number, y: number, u: number, v: number, alpha: number) {
    batch[count++] = x;
    batch[count++] = y;
    batch[count++] = u;
    batch[count++] = v;
    batch[count++] = alpha;
  }
  const draw: QuadPainter = (c, img, sx, sy, sw, sh, left, right, y, leftEnd, rightEnd, ey) => {
    if (ey === y || sw <= 0 || sh === 0) return;
    if (img !== current) {
      flush();
      let t = textures.get(img);
      if (!t) {
        t = gl.createTexture();
        if (!t) return;
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        // Ribbon rows are just 2px high; never blend adjacent states via mips.
        if (img.naturalHeight >= 100 && img.naturalWidth !== 244) {
          gl.generateMipmap(gl.TEXTURE_2D);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        } else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        textures.set(img, t);
      } else gl.bindTexture(gl.TEXTURE_2D, t);
      current = img;
    }
    if (count + 30 > batch.length) flush();
    const u = sx / img.naturalWidth,
      v = sy / img.naturalHeight,
      r = (sx + sw) / img.naturalWidth,
      b = (sy + sh) / img.naturalHeight;
    const a = c.globalAlpha;
    push(right, y, r, v, a);
    push(rightEnd, ey, r, b, a);
    push(leftEnd, ey, u, b, a);
    push(right, y, r, v, a);
    push(leftEnd, ey, u, b, a);
    push(left, y, u, v, a);
  };
  function begin(c: Ctx, v: Stage) {
    const { width, height } = c.canvas;
    if (surface.width !== width) surface.width = width;
    if (surface.height !== height) surface.height = height;
    gl!.viewport(0, 0, width, height);
    gl!.uniform2f(size, v.w, v.h);
    gl!.clear(gl!.COLOR_BUFFER_BIT);
  }
  function end(c: Ctx, v: Stage) {
    flush();
    c.drawImage(surface, 0, 0, v.w, v.h);
  }
  function dispose() {
    for (const t of textures.values()) gl!.deleteTexture(t);
    textures.clear();
    gl!.deleteBuffer(buffer);
    gl!.deleteProgram(shader);
  }
  return { begin, end, draw, dispose };
}
export function createMesh(onChange: () => void) {
  const canvas = document.createElement('canvas');
  let device = gpu(canvas);
  const lost = (e: Event) => {
    e.preventDefault();
    device = undefined;
    onChange();
  };
  const restore = () => {
    device = gpu(canvas);
    onChange();
  };
  canvas.addEventListener('webglcontextlost', lost);
  canvas.addEventListener('webglcontextrestored', restore);
  return {
    get device() {
      return device;
    },
    dispose() {
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', restore);
      device?.dispose();
      if (device) canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
      device = undefined;
      canvas.width = canvas.height = 1;
    },
  };
}
export type Mesh = ReturnType<typeof createMesh>['device'];
