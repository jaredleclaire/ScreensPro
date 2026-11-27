// 3D view of a set: either an imported .glb model drawn as authored, or the project's screens
// as flat, labeled rectangles over a floor grid. Orbit camera either way.
//
// Plain JavaScript with no imports, on purpose: the app imports it as a module, and the
// spec export inlines this exact source into a stand-alone HTML file. Keep it self-contained.
//
// Scene units are meters and degrees. A screen's position is the center of its bottom edge;
// +X is to the viewer's right, +Y is up, +Z is toward the audience. At zero rotation a screen
// faces +Z.

const VERT = `
attribute vec3 aPos;
attribute vec3 aNormal;
attribute vec2 aUv;
uniform mat4 uMvp;
uniform mat4 uModel;
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vWorld;
void main() {
  vUv = aUv;
  vNormal = (uModel * vec4(aNormal, 0.0)).xyz;
  vWorld = (uModel * vec4(aPos, 1.0)).xyz;
  gl_Position = uMvp * vec4(aPos, 1.0);
}`;

// One program draws everything. Screens and the grid are unlit; model surfaces get a fixed
// light plus their emission, which is how LED surfaces are usually authored.
const FRAG = `
precision mediump float;
uniform sampler2D uTex;
uniform sampler2D uEmTex;
uniform vec4 uBase;
uniform vec4 uBack;
uniform vec3 uEmissive;
uniform vec3 uEye;
uniform float uUseTex;
uniform float uUseEmTex;
uniform float uLit;
uniform float uBackFlat;
uniform float uCutoff;
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vWorld;
void main() {
  if (uBackFlat > 0.5 && !gl_FrontFacing) {
    if (uUseTex > 0.5 && texture2D(uTex, vUv).a < uCutoff) discard;
    gl_FragColor = uBack;
    return;
  }
  vec4 c = uBase;
  if (uUseTex > 0.5) c *= texture2D(uTex, vUv);
  if (c.a < uCutoff) discard;
  // Light whichever side faces the camera, so inside-out faces from CAD conversions still read.
  vec3 n = normalize(vNormal);
  if (dot(n, uEye - vWorld) < 0.0) n = -n;
  float light = mix(1.0, 0.45 + 0.55 * max(dot(n, normalize(vec3(0.35, 0.8, 0.5))), 0.0), uLit);
  vec3 e = uEmissive;
  if (uUseEmTex > 0.5) e *= texture2D(uEmTex, vUv).rgb;
  gl_FragColor = vec4(min(c.rgb * light + e, 1.0), c.a);
}`;

// ---- 4x4 matrices, column-major ----

function mul(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
      o[c * 4 + r] = s;
    }
  return o;
}

const translate = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
const scale = (x, y, z) => new Float32Array([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1]);

function rotate(axis, degrees) {
  const t = (degrees * Math.PI) / 180;
  const c = Math.cos(t);
  const s = Math.sin(t);
  if (axis === 'x') return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
  if (axis === 'y') return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
  return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}

function perspective(fovY, aspect, near, far) {
  const f = 1 / Math.tan(fovY / 2);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0]);
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** View matrix plus the camera's right and up vectors, used for panning. */
function lookAt(eye, target) {
  const f = unit(sub(target, eye));
  const r = unit(cross(f, [0, 1, 0]));
  const u = cross(r, f);
  const m = new Float32Array([r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -dot(r, eye), -dot(u, eye), dot(f, eye), 1]);
  return { m, right: r, up: u };
}

/** Model matrix for a screen: a unit quad (x -0.5..0.5, y 0..1) scaled, rotated, then moved. */
export function screenMatrix(s) {
  let m = translate(s.x, s.y, s.z);
  m = mul(m, rotate('y', s.ry));
  m = mul(m, rotate('x', s.rx));
  m = mul(m, rotate('z', s.rz));
  return mul(m, scale(s.w, s.h, 1));
}

/** Apply a matrix to a point. */
export function transform(m, p) {
  return [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
}

/** World-space corners of a screen: bottom-left, bottom-right, top-right, top-left as seen from the front. */
export function screenCorners(s) {
  const m = screenMatrix(s);
  return [[-0.5, 0, 0], [0.5, 0, 0], [0.5, 1, 0], [-0.5, 1, 0]].map((p) => transform(m, p));
}

/** Axis-aligned bounds of every screen, always including the floor. */
export function sceneBounds(scene) {
  const min = [Infinity, 0, Infinity];
  const max = [-Infinity, 0, -Infinity];
  for (const s of scene.screens)
    for (const p of screenCorners(s))
      for (let i = 0; i < 3; i++) {
        min[i] = Math.min(min[i], p[i]);
        max[i] = Math.max(max[i], p[i]);
      }
  if (!scene.screens.length) return { min: [-1, 0, -1], max: [1, 1, 1] };
  return { min, max };
}

/** The viewer's background when the page sets none. */
export const DEFAULT_BACKGROUND = '#edf0f4';

/** A background color as rgb in 0-1, and the floor grid color that reads on it. */
function backdrop(hex) {
  const bg = hexToRgb(/^#[0-9a-f]{6}$/i.test(hex || '') ? hex : DEFAULT_BACKGROUND);
  // Grid lines a little toward black on a light background, toward white on a dark one.
  const toward = 0.2126 * bg[0] + 0.7152 * bg[1] + 0.0722 * bg[2] > 0.45 ? 0 : 1;
  return { bg, grid: bg.map((c) => c + (toward - c) * 0.18) };
}

function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  const n = m ? parseInt(m[1], 16) : 0x8a93a3;
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/**
 * The face of a screen: its color, an outline and its name, turned to run up tall screens.
 * Removed tiles are left transparent, which the shader cuts out of both sides.
 */
function faceCanvas(s) {
  const long = 512;
  const w = s.w >= s.h ? long : Math.max(16, Math.round((long * s.w) / s.h));
  const h = s.w >= s.h ? Math.max(16, Math.round((long * s.h) / s.w)) : long;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  const [r, gr, b] = hexToRgb(s.color);
  g.fillStyle = `rgb(${r * 255},${gr * 255},${b * 255})`;
  g.fillRect(0, 0, w, h);
  const dark = 0.299 * r + 0.587 * gr + 0.114 * b > 0.55;
  g.strokeStyle = dark ? 'rgba(0,0,0,0.45)' : 'rgba(255,255,255,0.6)';
  g.lineWidth = 6;
  g.strokeRect(3, 3, w - 6, h - 6);
  const tall = h > w * 1.5;
  const along = tall ? h : w;
  const across = tall ? w : h;
  const size = Math.max(8, Math.min(across * 0.5, (along * 0.9) / Math.max(1, s.name.length * 0.58), 72));
  g.font = `600 ${size}px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = dark ? '#14171c' : '#ffffff';
  g.translate(w / 2, h / 2);
  if (tall) g.rotate(-Math.PI / 2);
  g.fillText(s.name, 0, 0);
  if (s.holes && s.holes.length) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    // Outline every hole, then clear them all, so the outline is left only around the outside of a group.
    for (const k of s.holes) g.strokeRect(k.x * w, k.y * h, k.w * w, k.h * h);
    for (const k of s.holes) g.clearRect(k.x * w, k.y * h, k.w * w, k.h * h);
  }
  return c;
}

/** Floor grid lines at 1 m spacing, covering the bounds with a margin. */
function gridLines(bounds) {
  const pad = 2;
  const x0 = Math.floor(bounds.min[0] - pad);
  const x1 = Math.ceil(bounds.max[0] + pad);
  const z0 = Math.floor(bounds.min[2] - pad);
  const z1 = Math.ceil(bounds.max[2] + pad);
  const v = [];
  for (let x = x0; x <= x1; x++) v.push(x, 0, z0, x, 0, z1);
  for (let z = z0; z <= z1; z++) v.push(x0, 0, z, x1, 0, z);
  return new Float32Array(v);
}

// ---- binary glTF (.glb) ----

const COMPONENT = {
  5120: [Int8Array, 'getInt8', 127],
  5121: [Uint8Array, 'getUint8', 255],
  5122: [Int16Array, 'getInt16', 32767],
  5123: [Uint16Array, 'getUint16', 65535],
  5125: [Uint32Array, 'getUint32', 1],
  5126: [Float32Array, 'getFloat32', 1],
};
const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

export function decodeBase64(text) {
  const bin = atob(text);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const IDENTITY = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

/** A node's own transform: its matrix, or translation x rotation (quaternion) x scale. */
function nodeMatrix(node) {
  if (node.matrix) return new Float32Array(node.matrix);
  const [x, y, z, w] = node.rotation || [0, 0, 0, 1];
  const [sx, sy, sz] = node.scale || [1, 1, 1];
  const [tx, ty, tz] = node.translation || [0, 0, 0];
  return new Float32Array([
    (1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
    tx, ty, tz, 1,
  ]);
}

/** Linear color component to sRGB, so factors match the textures they multiply. */
const toSrgb = (v) => Math.pow(Math.min(1, Math.max(0, v)), 1 / 2.2);

/** Smooth per-vertex normals for a mesh that was exported without any. */
function computeNormals(positions, indices) {
  const normals = new Float32Array(positions.length);
  const count = indices ? indices.length : positions.length / 3;
  for (let i = 0; i + 2 < count; i += 3) {
    const [a, b, c] = indices ? [indices[i], indices[i + 1], indices[i + 2]] : [i, i + 1, i + 2];
    const p = (k) => [positions[k * 3], positions[k * 3 + 1], positions[k * 3 + 2]];
    const n = cross(sub(p(b), p(a)), sub(p(c), p(a)));
    for (const k of [a, b, c]) for (let j = 0; j < 3; j++) normals[k * 3 + j] += n[j];
  }
  return normals;
}

/**
 * Read a .glb into plain arrays ready to draw. Covers what a Blender export of a static
 * set contains: triangle meshes, node transforms, base color and emission (factors and
 * embedded textures). Throws an Error with a readable message for files it cannot show.
 */
export function readGlb(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < 20 || dv.getUint32(0, true) !== 0x46546c67) throw new Error('This is not a binary glTF (.glb) file.');
  if (dv.getUint32(4, true) !== 2) throw new Error('Only glTF version 2 files are supported.');
  let json = null;
  let bin = null;
  for (let o = 12; o + 8 <= bytes.byteLength; ) {
    const length = dv.getUint32(o, true);
    const type = dv.getUint32(o + 4, true);
    const chunk = bytes.subarray(o + 8, o + 8 + length);
    if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(chunk));
    else if (type === 0x004e4942) bin = chunk;
    o += 8 + length;
  }
  if (!json) throw new Error('The .glb file has no scene description.');

  const required = json.extensionsRequired || [];
  if (required.includes('KHR_draco_mesh_compression')) throw new Error('This model uses Draco compression. Export it again with compression turned off.');
  if (required.some((e) => e.includes('meshopt'))) throw new Error('This model uses meshopt compression. Export it again with compression turned off.');

  const warnings = new Set();
  const view = (index) => {
    const v = json.bufferViews[index];
    if (!bin || v.buffer !== 0 || json.buffers[0].uri) throw new Error('This model keeps its data in separate files. Export it as a single .glb.');
    return v;
  };

  /** Accessor contents as a tightly packed typed array of its own component type. */
  const accessor = (index) => {
    const a = json.accessors[index];
    if (a.sparse || a.bufferView === undefined) throw new Error('This model uses sparse accessors, which are not supported.');
    const [Type, getter, max] = COMPONENT[a.componentType];
    const n = WIDTH[a.type];
    const v = view(a.bufferView);
    const size = Type.BYTES_PER_ELEMENT;
    const start = bin.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0);
    const stride = v.byteStride || n * size;
    let data;
    if (stride === n * size) {
      data = new Type(bin.buffer.slice(start, start + a.count * n * size));
    } else {
      const src = new DataView(bin.buffer);
      data = new Type(a.count * n);
      for (let i = 0; i < a.count; i++) for (let j = 0; j < n; j++) data[i * n + j] = src[getter](start + i * stride + j * size, true);
    }
    return { data, n, max, normalized: !!a.normalized, float: Type === Float32Array };
  };
  const floats = (index) => {
    const { data, max, normalized, float } = accessor(index);
    if (float) return data;
    const out = new Float32Array(data.length);
    for (let i = 0; i < data.length; i++) out[i] = normalized ? Math.max(data[i] / max, -1) : data[i];
    return out;
  };

  const images = (json.images || []).map((img) => {
    if (img.bufferView === undefined) {
      warnings.add('Some textures are linked rather than embedded and are not shown.');
      return null;
    }
    const v = view(img.bufferView);
    const start = bin.byteOffset + (v.byteOffset || 0);
    return { mime: img.mimeType || 'image/png', bytes: new Uint8Array(bin.buffer.slice(start, start + v.byteLength)) };
  });

  /** Texture reference -> { image, wrapS, wrapT, texCoord }, or null when it cannot be shown. */
  const texture = (ref) => {
    if (!ref) return null;
    const t = json.textures[ref.index];
    const ext = t.extensions || {};
    const source = t.source !== undefined ? t.source : ext.EXT_texture_webp ? ext.EXT_texture_webp.source : undefined;
    if (source === undefined || !images[source]) {
      if (ext.KHR_texture_basisu) warnings.add('Some textures use Basis/KTX2 compression and are not shown. Export them as PNG or JPEG.');
      return null;
    }
    if (ref.extensions && ref.extensions.KHR_texture_transform) warnings.add('Some textures are offset or scaled with a mapping node, which is ignored. Bake the mapping into the UVs.');
    const sampler = (json.samplers || [])[t.sampler] || {};
    return { image: source, wrapS: sampler.wrapS || 10497, wrapT: sampler.wrapT || 10497, texCoord: ref.texCoord || 0 };
  };

  const materials = (json.materials || []).map((m, i) => {
    const pbr = m.pbrMetallicRoughness || {};
    const ext = m.extensions || {};
    const f = pbr.baseColorFactor || [1, 1, 1, 1];
    const strength = ext.KHR_materials_emissive_strength ? ext.KHR_materials_emissive_strength.emissiveStrength : 1;
    return {
      name: m.name || `Material ${i + 1}`,
      base: [toSrgb(f[0]), toSrgb(f[1]), toSrgb(f[2]), f[3]],
      baseTex: texture(pbr.baseColorTexture),
      emissive: (m.emissiveFactor || [0, 0, 0]).map((v) => toSrgb(v * strength)),
      emissiveTex: texture(m.emissiveTexture),
      unlit: !!ext.KHR_materials_unlit,
      blend: m.alphaMode === 'BLEND',
      cutoff: m.alphaMode === 'MASK' ? (m.alphaCutoff === undefined ? 0.5 : m.alphaCutoff) : 0,
    };
  });
  const DEFAULT_MATERIAL = { name: 'No material', base: [0.82, 0.82, 0.82, 1], baseTex: null, emissive: [0, 0, 0], emissiveTex: null, unlit: false, blend: false, cutoff: 0 };

  const prims = [];
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  let meshes = 0;
  let triangles = 0;

  const visit = (index, parent) => {
    const node = json.nodes[index];
    const world = mul(parent, nodeMatrix(node));
    if (node.mesh !== undefined) {
      meshes++;
      // Blender writes object names on nodes and mesh data names on meshes.
      const object = node.name || json.meshes[node.mesh].name || `Object ${index + 1}`;
      for (const prim of json.meshes[node.mesh].primitives) {
        if ((prim.mode === undefined ? 4 : prim.mode) !== 4 || prim.attributes.POSITION === undefined) {
          warnings.add('Lines and points in the model are not shown.');
          continue;
        }
        const material = prim.material === undefined ? DEFAULT_MATERIAL : materials[prim.material];
        const positions = floats(prim.attributes.POSITION);
        const indices = prim.indices === undefined ? null : Uint32Array.from(accessor(prim.indices).data);
        const mapped = material.baseTex || material.emissiveTex;
        const uvSet = prim.attributes[`TEXCOORD_${mapped ? mapped.texCoord : 0}`];
        prims.push({
          object,
          positions,
          normals: prim.attributes.NORMAL === undefined ? computeNormals(positions, indices) : floats(prim.attributes.NORMAL),
          uvs: uvSet === undefined ? null : floats(uvSet),
          indices,
          world,
          material,
        });
        triangles += (indices ? indices.length : positions.length / 3) / 3;
        for (let i = 0; i < positions.length; i += 3) {
          const p = transform(world, [positions[i], positions[i + 1], positions[i + 2]]);
          for (let k = 0; k < 3; k++) {
            if (p[k] < min[k]) min[k] = p[k];
            if (p[k] > max[k]) max[k] = p[k];
          }
        }
      }
    }
    for (const child of node.children || []) visit(child, world);
  };
  const scene = (json.scenes || [])[json.scene || 0];
  const children = new Set((json.nodes || []).flatMap((n) => n.children || []));
  const roots = scene ? scene.nodes || [] : (json.nodes || []).map((_, i) => i).filter((i) => !children.has(i));
  for (const root of roots) visit(root, IDENTITY);

  if (!prims.length) throw new Error('The model has no meshes to show.');
  return {
    prims,
    images,
    bounds: { min, max },
    stats: { meshes, triangles: Math.round(triangles), textures: images.filter(Boolean).length },
    warnings: [...warnings],
  };
}

/**
 * Draw `scene` into `host` and make it orbitable. `scene.model`, when present, is a .glb
 * as bytes or base64 and is drawn as authored, except the surfaces in `scene.surfaces`,
 * which show the image given for them. Returns a handle whose setSurfaces() swaps those
 * images without moving the camera, and whose destroy() releases the listeners and the
 * GL context's resources.
 */
export function mountViewer(host, scene) {
  host.textContent = '';
  const canvas = document.createElement('canvas');
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', scene.model ? '3D view of the set. Drag to orbit.' : `3D view of ${scene.screens.length} ${scene.screens.length === 1 ? 'screen' : 'screens'}. Drag to orbit.`);
  host.appendChild(canvas);
  const note = (text) => {
    const el = document.createElement('p');
    el.className = 'viewer-note';
    el.textContent = text;
    host.appendChild(el);
  };

  // WebGL 2 for 32-bit indices and repeating, mipmapped textures of any size.
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, preserveDrawingBuffer: true });
  if (!gl) {
    host.textContent = 'The 3D view needs WebGL 2, which this browser does not provide.';
    return { setSurfaces() {}, setSpin() {}, getCamera: () => null, setHome() {}, setBackground() {}, destroy() {} };
  }

  const compile = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    return sh;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  gl.useProgram(prog);
  const aPos = gl.getAttribLocation(prog, 'aPos');
  const aNormal = gl.getAttribLocation(prog, 'aNormal');
  const aUv = gl.getAttribLocation(prog, 'aUv');
  const U = {};
  for (const name of ['uMvp', 'uModel', 'uTex', 'uEmTex', 'uBase', 'uBack', 'uEmissive', 'uEye', 'uUseTex', 'uUseEmTex', 'uLit', 'uBackFlat', 'uCutoff']) U[name] = gl.getUniformLocation(prog, name);
  gl.uniform1i(U.uTex, 0);
  gl.uniform1i(U.uEmTex, 1);

  let destroyed = false;
  let frame = 0;
  const redraw = () => {
    if (!frame && !destroyed) frame = requestAnimationFrame(draw);
  };

  const buffer = (target, data) => {
    const b = gl.createBuffer();
    gl.bindBuffer(target, b);
    gl.bufferData(target, data, gl.STATIC_DRAW);
    return b;
  };
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  const finishTexture = (wrapS, wrapT) => {
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapS);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrapT);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  };

  // One quad shared by every screen: position xyz, then uv with v = 0 at the top.
  const quad = buffer(gl.ARRAY_BUFFER, new Float32Array([-0.5, 0, 0, 0, 1, 0.5, 0, 0, 1, 1, 0.5, 1, 0, 1, 0, -0.5, 1, 0, 0, 0]));

  const items = scene.screens.map((s) => {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, s.image || faceCanvas(s));
    finishTexture(gl.CLAMP_TO_EDGE, gl.CLAMP_TO_EDGE);
    const [r, g, b] = hexToRgb(s.color);
    // The back of a screen is a muted version of its color, with no label.
    return { tex, model: screenMatrix(s), back: [r * 0.3 + 0.25, g * 0.3 + 0.25, b * 0.3 + 0.25, 1] };
  });

  // The set model, if there is one. A file that cannot be read leaves the screens showing.
  let model = null;
  if (scene.model) {
    try {
      model = readGlb(typeof scene.model === 'string' ? decodeBase64(scene.model) : scene.model);
    } catch (err) {
      note(`The set model could not be shown. ${err instanceof Error ? err.message : ''}`);
    }
  }
  const white = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, white);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
  // Textures decode in the background; surfaces are plain until theirs arrives.
  const textures = new Map();
  const textureFor = (ref) => {
    if (!ref) return null;
    const key = `${ref.image}/${ref.wrapS}/${ref.wrapT}`;
    if (!textures.has(key)) {
      const slot = { tex: white };
      textures.set(key, slot);
      const img = model.images[ref.image];
      createImageBitmap(new Blob([img.bytes], { type: img.mime }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
        .then((bitmap) => {
          if (destroyed) return;
          slot.tex = gl.createTexture();
          gl.bindTexture(gl.TEXTURE_2D, slot.tex);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
          finishTexture(ref.wrapS, ref.wrapT);
          redraw();
        })
        .catch(() => {});
    }
    return textures.get(key);
  };
  const parts = (model ? model.prims : []).map((p) => ({
    positions: buffer(gl.ARRAY_BUFFER, p.positions),
    normals: buffer(gl.ARRAY_BUFFER, p.normals),
    uvs: p.uvs ? buffer(gl.ARRAY_BUFFER, p.uvs) : null,
    indices: p.indices ? buffer(gl.ELEMENT_ARRAY_BUFFER, p.indices) : null,
    count: p.indices ? p.indices.length : p.positions.length / 3,
    world: p.world,
    key: `${p.object}\n${p.material.name}`,
    material: p.material,
    baseTex: p.uvs ? textureFor(p.material.baseTex) : null,
    emissiveTex: p.uvs ? textureFor(p.material.emissiveTex) : null,
  }));
  // Opaque surfaces first, so see-through ones blend over them.
  parts.sort((a, b) => Number(a.material.blend) - Number(b.material.blend));

  // Surfaces showing an image in place of their material, keyed by object and material name.
  // An image replaces the old one only once decoded, so swapping images does not flash.
  const surfaceKey = (object, material) => `${object}\n${material}`;
  let overrides = new Map();
  let surfaceToken = 0;
  const setSurfaces = (list) => {
    if (destroyed) return;
    const token = ++surfaceToken;
    const wanted = list || [];
    Promise.all(
      wanted.map((s) =>
        fetch(s.image)
          .then((r) => r.blob())
          .then((blob) => createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }))
          .then((bitmap) => ({ key: surfaceKey(s.object, s.material), bitmap }))
          .catch(() => null),
      ),
    ).then((loaded) => {
      if (destroyed || token !== surfaceToken) return;
      const next = new Map();
      for (const item of loaded) {
        if (!item) continue;
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, item.bitmap);
        finishTexture(gl.CLAMP_TO_EDGE, gl.CLAMP_TO_EDGE);
        next.set(item.key, tex);
      }
      for (const tex of overrides.values()) gl.deleteTexture(tex);
      overrides = next;
      redraw();
    });
  };
  if (model) setSurfaces(scene.surfaces);

  // Frame the model when there is one, otherwise the screens standing on the floor.
  let bounds = sceneBounds(scene);
  if (model) {
    const mb = model.bounds;
    bounds = scene.screens.length ? { min: mb.min.map((v, i) => Math.min(v, bounds.min[i])), max: mb.max.map((v, i) => Math.max(v, bounds.max[i])) } : mb;
  }
  // A model brings its own floor, and a grid drawn through it would flicker.
  const grid = model ? null : gridLines(bounds);
  const gridBuf = grid ? buffer(gl.ARRAY_BUFFER, grid) : null;

  // The camera frames everything, or the part of the scene the page asks for, unless the
  // page gives a view of its own. Zoom limits and clipping stay set by the framing.
  const framed = scene.frame || bounds;
  const center = [0, 1, 2].map((i) => (framed.min[i] + framed.max[i]) / 2);
  const radius = Math.max(0.5, Math.hypot(...sub(framed.max, framed.min)) / 2);
  const FOV = (35 * Math.PI) / 180;
  const fitted = { yaw: 0.45, pitch: 0.32, dist: (radius / Math.sin(FOV / 2)) * 0.8, target: center };
  const copyCam = (c) => ({ yaw: c.yaw, pitch: c.pitch, dist: c.dist, target: [...c.target] });
  let home = copyCam(scene.camera || fitted);
  let colors = backdrop(scene.background);
  let cam = copyCam(home);

  // An optional slow turn around the stage, for pages that show the viewer unattended.
  // It stops for good once the camera is moved by hand, until the view is reset.
  let drag = null;
  let spinWanted = false;
  let handled = false;
  let lastTime = 0;
  const spinning = () => spinWanted && !handled && !drag && !beforePrint;

  function draw(time) {
    frame = 0;
    const w = canvas.width;
    const h = canvas.height;
    if (!w || !h || destroyed) return;
    if (spinning()) {
      const now = typeof time === 'number' ? time : performance.now();
      if (lastTime) cam.yaw += Math.min(0.05, (now - lastTime) / 1000) * 0.18;
      lastTime = now;
      redraw();
    } else {
      lastTime = 0;
    }
    gl.viewport(0, 0, w, h);
    gl.clearColor(colors.bg[0], colors.bg[1], colors.bg[2], 1);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const cp = Math.cos(cam.pitch);
    const eye = [cam.target[0] + cam.dist * Math.sin(cam.yaw) * cp, cam.target[1] + cam.dist * Math.sin(cam.pitch), cam.target[2] + cam.dist * Math.cos(cam.yaw) * cp];
    const view = lookAt(eye, cam.target);
    cam.right = view.right;
    cam.up = view.up;
    const vp = mul(perspective(FOV, w / h, Math.max(0.02, cam.dist / 500), cam.dist + Math.hypot(...sub(cam.target, center)) + radius * 6), view.m);
    gl.uniform3fv(U.uEye, eye);

    const useTextures = (base, emissive) => {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, emissive || white);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, base || white);
      gl.uniform1f(U.uUseTex, base ? 1 : 0);
      gl.uniform1f(U.uUseEmTex, emissive ? 1 : 0);
    };
    const attribute = (location, buf, size, stride, offset) => {
      if (!buf) {
        gl.disableVertexAttribArray(location);
        gl.vertexAttrib3f(location, 0, 1, 0);
        return;
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, stride, offset);
    };

    // Unlit: the floor grid and the app's own screens.
    gl.uniform1f(U.uLit, 0);
    gl.uniform1f(U.uCutoff, 0);
    gl.uniform3f(U.uEmissive, 0, 0, 0);
    attribute(aNormal, null);
    if (gridBuf) {
      attribute(aPos, gridBuf, 3, 0, 0);
      attribute(aUv, null);
      gl.uniformMatrix4fv(U.uMvp, false, vp);
      gl.uniformMatrix4fv(U.uModel, false, IDENTITY);
      gl.uniform1f(U.uBackFlat, 0);
      gl.uniform4f(U.uBase, colors.grid[0], colors.grid[1], colors.grid[2], 1);
      useTextures(null, null);
      gl.drawArrays(gl.LINES, 0, grid.length / 3);
    }
    gl.uniform1f(U.uBackFlat, 1);
    gl.uniform4f(U.uBase, 1, 1, 1, 1);
    // Screens with removed tiles have transparent holes in their face.
    gl.uniform1f(U.uCutoff, 0.5);
    for (const it of items) {
      attribute(aPos, quad, 3, 20, 0);
      attribute(aUv, quad, 2, 20, 12);
      useTextures(it.tex, null);
      gl.uniformMatrix4fv(U.uMvp, false, mul(vp, it.model));
      gl.uniformMatrix4fv(U.uModel, false, it.model);
      gl.uniform4fv(U.uBack, it.back);
      gl.drawArrays(gl.TRIANGLE_FAN, 0, 4);
    }

    // The set model, as authored except where a surface shows an image.
    gl.uniform1f(U.uBackFlat, 0);
    for (const part of parts) {
      const m = part.material;
      // An image needs UVs to map it; without them the surface stays as authored.
      const image = part.uvs ? overrides.get(part.key) : undefined;
      if (image) {
        gl.disable(gl.BLEND);
        gl.depthMask(true);
        attribute(aPos, part.positions, 3, 0, 0);
        attribute(aNormal, part.normals, 3, 0, 0);
        attribute(aUv, part.uvs, 2, 0, 0);
        useTextures(image, null);
        gl.uniformMatrix4fv(U.uMvp, false, mul(vp, part.world));
        gl.uniformMatrix4fv(U.uModel, false, part.world);
        // Unlit, as an LED face reads, and see-through where tiles are removed.
        gl.uniform4f(U.uBase, 1, 1, 1, 1);
        gl.uniform3f(U.uEmissive, 0, 0, 0);
        gl.uniform1f(U.uLit, 0);
        gl.uniform1f(U.uCutoff, 0.5);
        if (part.indices) {
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, part.indices);
          gl.drawElements(gl.TRIANGLES, part.count, gl.UNSIGNED_INT, 0);
        } else {
          gl.drawArrays(gl.TRIANGLES, 0, part.count);
        }
        continue;
      }
      if (m.blend) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
      }
      attribute(aPos, part.positions, 3, 0, 0);
      attribute(aNormal, part.normals, 3, 0, 0);
      attribute(aUv, part.uvs, 2, 0, 0);
      useTextures(part.baseTex && part.baseTex.tex, part.emissiveTex && part.emissiveTex.tex);
      gl.uniformMatrix4fv(U.uMvp, false, mul(vp, part.world));
      gl.uniformMatrix4fv(U.uModel, false, part.world);
      gl.uniform4fv(U.uBase, m.base);
      gl.uniform3fv(U.uEmissive, m.emissive);
      gl.uniform1f(U.uLit, m.unlit ? 0 : 1);
      gl.uniform1f(U.uCutoff, m.cutoff);
      if (part.indices) {
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, part.indices);
        gl.drawElements(gl.TRIANGLES, part.count, gl.UNSIGNED_INT, 0);
      } else {
        gl.drawArrays(gl.TRIANGLES, 0, part.count);
      }
    }
  }

  const fit = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(canvas.clientWidth * dpr);
    const h = Math.round(canvas.clientHeight * dpr);
    if (w && h && (w !== canvas.width || h !== canvas.height)) {
      canvas.width = w;
      canvas.height = h;
      // Draw at once: a resized canvas is blank until redrawn, and printing does not wait for a frame.
      if (frame) cancelAnimationFrame(frame);
      draw();
    }
  };
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : null;
  if (observer) observer.observe(canvas);
  for (const warning of model ? model.warnings : []) note(warning);

  const zoom = (factor) => {
    handled = true;
    cam.dist = Math.min(fitted.dist * 6, Math.max(fitted.dist / 40, cam.dist * factor));
    redraw();
  };
  const reset = () => {
    cam = copyCam(home);
    handled = false;
    redraw();
  };

  // Print always shows the home view, whatever the reader has orbited to; the view comes back after.
  let beforePrint = null;
  const onBeforePrint = () => {
    if (beforePrint) return;
    beforePrint = cam;
    cam = copyCam(home);
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    draw();
  };
  const onAfterPrint = () => {
    if (!beforePrint) return;
    cam = beforePrint;
    beforePrint = null;
    redraw();
  };
  window.addEventListener('beforeprint', onBeforePrint);
  window.addEventListener('afterprint', onAfterPrint);

  const onDown = (e) => {
    drag = { x: e.clientX, y: e.clientY, pan: e.shiftKey || e.button === 2 };
    handled = true;
    canvas.setPointerCapture(e.pointerId);
  };
  const onMove = (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    drag.x = e.clientX;
    drag.y = e.clientY;
    if (drag.pan) {
      const k = (cam.dist * Math.tan(FOV / 2) * 2) / canvas.clientHeight;
      for (let i = 0; i < 3; i++) cam.target[i] += (-dx * cam.right[i] + dy * cam.up[i]) * k;
    } else {
      cam.yaw -= dx * 0.006;
      cam.pitch = Math.min(1.55, Math.max(-0.2, cam.pitch + dy * 0.006));
    }
    redraw();
  };
  const onUp = () => {
    drag = null;
  };
  // Plain scrolling is left to the page; pinch and ctrl/cmd-scroll zoom.
  const onWheel = (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    zoom(Math.exp(e.deltaY * 0.01));
  };
  const onMenu = (e) => e.preventDefault();
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('contextmenu', onMenu);
  canvas.addEventListener('dblclick', reset);

  const ui = document.createElement('div');
  ui.className = 'viewer-ui';
  for (const [label, name, act] of [['+', 'Zoom in', () => zoom(0.8)], ['−', 'Zoom out', () => zoom(1.25)], ['Reset', 'Reset view', reset]]) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.setAttribute('aria-label', name);
    b.addEventListener('click', act);
    ui.appendChild(b);
  }
  host.appendChild(ui);

  fit();
  redraw();

  return {
    setSurfaces,
    setSpin(on) {
      spinWanted = !!on;
      redraw();
    },
    getCamera() {
      return copyCam(beforePrint || cam);
    },
    setBackground(color) {
      colors = backdrop(color);
      redraw();
    },
    setHome(camera) {
      home = copyCam(camera || fitted);
      // A view nobody has moved follows its home; one moved by hand stays put.
      if (!handled) reset();
    },
    destroy() {
      destroyed = true;
      window.removeEventListener('beforeprint', onBeforePrint);
      window.removeEventListener('afterprint', onAfterPrint);
      if (frame) cancelAnimationFrame(frame);
      if (observer) observer.disconnect();
      const lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
      host.textContent = '';
    },
  };
}
