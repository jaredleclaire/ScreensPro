/**
 * Minimal OpenEXR writer: single-part scanline images of 32-bit float
 * channels, uncompressed or ZIP-compressed (16 scanlines per block).
 *
 * Rows are produced on demand and encoded block by block, so a large image
 * never has to exist uncompressed in memory.
 */

export interface ExrImage {
  width: number;
  height: number;
  /** Channel names, e.g. ['R', 'G', 'B', 'A']. Stored alphabetically, as the format requires. */
  channels: string[];
  compression: 'zip' | 'none';
  /**
   * Fill one scanline (y = 0 is the top row). `rows` holds one zeroed
   * Float32Array of `width` values per channel, in the order of `channels`.
   */
  fillRow: (y: number, rows: Float32Array[]) => void;
}

const ZIP_LINES = 16;
const PIXEL_TYPE_FLOAT = 2;

class Bytes {
  private parts: number[] = [];
  u8(v: number) {
    this.parts.push(v & 0xff);
    return this;
  }
  i32(v: number) {
    for (let i = 0; i < 4; i++) this.parts.push((v >> (8 * i)) & 0xff);
    return this;
  }
  f32(v: number) {
    const b = new Uint8Array(new Float32Array([v]).buffer);
    this.parts.push(...b);
    return this;
  }
  str(s: string) {
    for (const c of s) this.parts.push(c.charCodeAt(0));
    this.parts.push(0);
    return this;
  }
  get length() {
    return this.parts.length;
  }
  bytes() {
    return new Uint8Array(this.parts);
  }
}

function header(img: ExrImage, sorted: string[]): Uint8Array {
  const h = new Bytes();
  h.i32(20000630).i32(2); // magic, version 2 (scanline, single part)

  const attr = (name: string, type: string, value: Bytes) => {
    h.str(name).str(type).i32(value.length);
    for (const b of value.bytes()) h.u8(b);
  };

  const chlist = new Bytes();
  for (const name of sorted) chlist.str(name).i32(PIXEL_TYPE_FLOAT).u8(0).u8(0).u8(0).u8(0).i32(1).i32(1);
  chlist.u8(0);
  const window = () => new Bytes().i32(0).i32(0).i32(img.width - 1).i32(img.height - 1);

  attr('channels', 'chlist', chlist);
  attr('compression', 'compression', new Bytes().u8(img.compression === 'zip' ? 3 : 0));
  attr('dataWindow', 'box2i', window());
  attr('displayWindow', 'box2i', window());
  attr('lineOrder', 'lineOrder', new Bytes().u8(0)); // increasing Y
  attr('pixelAspectRatio', 'float', new Bytes().f32(1));
  attr('screenWindowCenter', 'v2f', new Bytes().f32(0).f32(0));
  attr('screenWindowWidth', 'float', new Bytes().f32(1));
  h.u8(0);
  return h.bytes();
}

async function deflate(data: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const stream = new Blob([data]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/**
 * OpenEXR's ZIP pre-filter: split the bytes into two interleaved halves
 * (which groups the similar bytes of neighbouring floats), then store each
 * byte as the difference from the one before.
 */
export function zipFilter(raw: Uint8Array): Uint8Array<ArrayBuffer> {
  const n = raw.length;
  const out = new Uint8Array(n);
  let t1 = 0;
  let t2 = (n + 1) >> 1;
  for (let i = 0; i < n; ) {
    out[t1++] = raw[i++];
    if (i < n) out[t2++] = raw[i++];
  }
  let prev = out[0];
  for (let i = 1; i < n; i++) {
    const cur = out[i];
    out[i] = (cur - prev + 384) & 0xff;
    prev = cur;
  }
  return out;
}

/** Encode an image. Returns the file as a list of chunks, ready to hand to a Blob. */
export async function encodeExr(img: ExrImage): Promise<Uint8Array<ArrayBuffer>[]> {
  const { width, height } = img;
  if (!(width >= 1 && height >= 1)) throw new Error('EXR image must be at least 1 × 1');
  // Rows are copied as raw float bytes, which are little-endian on every platform browsers run on.
  if (new Uint8Array(new Uint16Array([1]).buffer)[0] !== 1) throw new Error('EXR export needs a little-endian platform');

  const order = img.channels.map((name, i) => ({ name, i })).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const head = header(img, order.map((c) => c.name));
  const linesPerBlock = img.compression === 'zip' ? ZIP_LINES : 1;
  const blockCount = Math.ceil(height / linesPerBlock);
  const rows = img.channels.map(() => new Float32Array(width));
  const rowBytes = rows.map((r) => new Uint8Array(r.buffer));
  const lineSize = width * 4 * rows.length;

  const blocks: Uint8Array<ArrayBuffer>[] = [];
  for (let b = 0; b < blockCount; b++) {
    const y0 = b * linesPerBlock;
    const lines = Math.min(linesPerBlock, height - y0);
    const raw = new Uint8Array(lines * lineSize);
    for (let l = 0; l < lines; l++) {
      for (const r of rows) r.fill(0);
      img.fillRow(y0 + l, rows);
      // Within a scanline, each channel's values are stored together, channels in alphabetical order.
      order.forEach((c, k) => raw.set(rowBytes[c.i], l * lineSize + k * width * 4));
    }
    let data = raw;
    if (img.compression === 'zip') {
      const packed = await deflate(zipFilter(raw));
      // The format stores a block raw whenever compression does not make it smaller.
      if (packed.length < raw.length) data = packed;
    }
    const block = new Uint8Array(8 + data.length);
    const view = new DataView(block.buffer);
    view.setInt32(0, y0, true);
    view.setInt32(4, data.length, true);
    block.set(data, 8);
    blocks.push(block);
  }

  // Offset table: absolute file position of each block.
  const table = new Uint8Array(blockCount * 8);
  const tv = new DataView(table.buffer);
  let offset = head.length + table.length;
  blocks.forEach((block, i) => {
    tv.setBigUint64(i * 8, BigInt(offset), true);
    offset += block.length;
  });

  return [new Uint8Array(head), table, ...blocks];
}

/** Join chunks into one array. Handy for tests and small files. */
export function concat(chunks: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let p = 0;
  for (const c of chunks) {
    out.set(c, p);
    p += c.length;
  }
  return out;
}
