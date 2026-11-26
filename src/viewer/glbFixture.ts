// Hand-built .glb files for tests.

/** Pack a glTF JSON document and its binary buffer into a .glb. */
export function glb(json: object, bin: Uint8Array = new Uint8Array(0)): Uint8Array {
  const pad = (b: Uint8Array, fill: number) => {
    const out = new Uint8Array(Math.ceil(b.length / 4) * 4).fill(fill);
    out.set(b);
    return out;
  };
  const j = pad(new TextEncoder().encode(JSON.stringify(json)), 0x20);
  const b = pad(bin, 0);
  const out = new Uint8Array(12 + 8 + j.length + (b.length ? 8 + b.length : 0));
  const dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true);
  dv.setUint32(4, 2, true);
  dv.setUint32(8, out.length, true);
  dv.setUint32(12, j.length, true);
  dv.setUint32(16, 0x4e4f534a, true);
  out.set(j, 20);
  if (b.length) {
    dv.setUint32(20 + j.length, b.length, true);
    dv.setUint32(24 + j.length, 0x004e4942, true);
    out.set(b, 28 + j.length);
  }
  return out;
}

/**
 * One triangle (0,0,0) (1,0,0) (0,1,0), interleaved with UVs so the reader has to honour
 * the byte stride, indexed with 16-bit indices, on a node that is scaled by 2 and moved to x = 10.
 */
export function triangle(extra: object = {}): Uint8Array {
  const bin = new Uint8Array(3 * 20 + 8);
  const dv = new DataView(bin.buffer);
  [[0, 0, 0, 0, 1], [1, 0, 0, 1, 1], [0, 1, 0, 0, 0]].forEach((v, i) => v.forEach((n, j) => dv.setFloat32(i * 20 + j * 4, n, true)));
  [0, 1, 2].forEach((n, i) => dv.setUint16(60 + i * 2, n, true));
  return glb(
    {
      asset: { version: '2.0' },
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ children: [1], translation: [10, 0, 0] }, { mesh: 0, scale: [2, 2, 2] }],
      meshes: [{ primitives: [{ attributes: { POSITION: 0, TEXCOORD_0: 1 }, indices: 2, material: 0 }] }],
      materials: [{ pbrMetallicRoughness: { baseColorFactor: [1, 0, 0, 1] }, emissiveFactor: [0, 1, 0] }],
      accessors: [
        { bufferView: 0, byteOffset: 0, componentType: 5126, count: 3, type: 'VEC3' },
        { bufferView: 0, byteOffset: 12, componentType: 5126, count: 3, type: 'VEC2' },
        { bufferView: 1, componentType: 5123, count: 3, type: 'SCALAR' },
      ],
      bufferViews: [
        { buffer: 0, byteOffset: 0, byteLength: 60, byteStride: 20 },
        { buffer: 0, byteOffset: 60, byteLength: 6 },
      ],
      buffers: [{ byteLength: 68 }],
      ...extra,
    },
    bin,
  );
}
