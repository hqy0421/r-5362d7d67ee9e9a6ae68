import { deflateSync } from 'node:zlib';

const cache = new Map();
const headerSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const crcTable = Array.from({ length: 256 }, (_, index) => {
  let crc = index;
  for (let bit = 0; bit < 8; bit += 1) {
    crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  }
  return crc >>> 0;
});

function crc32(data) {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc = crcTable[(crc ^ byte) & 255] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, content) {
  const signature = Buffer.from(type);
  const payload = Buffer.concat([signature, content]);
  const result = Buffer.allocUnsafe(payload.length + 8);
  result.writeUInt32BE(content.length, 0);
  payload.copy(result, 4);
  result.writeUInt32BE(crc32(payload), result.length - 4);
  return result;
}

function palette() {
  return {
    ink: [39, 63, 68],
    blue: [54, 104, 127],
    land: [222, 226, 202],
    paper: [249, 240, 214],
    teal: [117, 150, 139],
    rose: [185, 109, 85]
  };
}

function colorAlongRibbon(x, y, wide, high, amended, colors) {
  const nx = x / wide;
  const ny = y / high;
  const shoreline = 0.44 + 0.045 * Math.sin(nx * 14) + (amended ? 0.025 : 0);
  const river = Math.abs(ny - shoreline) < 0.105 || ny < 0.12;
  const base = river ? colors.blue : ny < shoreline ? colors.land : colors.paper;
  const verticalRule = Math.abs(nx - 0.49) < 0.005 && (y % 28) < 16;
  const guide = Math.abs(ny - 0.73 - 0.10 * Math.sin(nx * 7)) < 0.006;
  const pier = nx > 0.14 && nx < 0.21 && ny > 0.3 && ny < 0.58;
  if (verticalRule) return colors.rose;
  if (guide) return colors.ink;
  if (pier || (nx > 0.78 && nx < 0.82 && ny > 0.41 && ny < 0.49)) return colors.teal;
  return base;
}

function colorForStock(x, y, wide, high, amended, colors) {
  const nx = x / wide;
  const ny = y / high;
  const group = Math.floor(nx / 0.23);
  const bar = (ny > 0.15 && ny < 0.84 && nx % 0.23 < 0.17);
  const levels = [0.52, 0.62, amended ? 0.75 : 0.70, 0.61, 0.58];
  if ((x % 187) < 2 || (y % 87) < 1) return colors.land;
  if (bar && 1 - ny < levels[group]) {
    return [colors.teal, colors.rose, colors.blue, colors.ink, colors.land][group];
  }
  return colors.paper;
}

function drawBytes(key, amended, wide, high, representation) {
  const colors = palette();
  const stride = wide * 3 + 1;
  const pixels = Buffer.alloc(stride * high);
  const colorAt = key === 'river' ? colorAlongRibbon : colorForStock;
  let grain = 842179 + (amended ? 193 : 0);
  for (let y = 0; y < high; y += 1) {
    for (let x = 0; x < wide; x += 1) {
      const guide = representation === 'overlay' && (x === Math.round(wide / 2) || y === Math.round(high / 2));
      const color = guide ? colors.rose : colorAt(x, y, wide, high, amended, colors);
      grain = (Math.imul(grain, 1664525) + 1013904223) >>> 0;
      const tone = (grain >>> 29) - 3;
      const offset = y * stride + 1 + x * 3;
      pixels[offset] = Math.min(255, color[0] + tone);
      pixels[offset + 1] = Math.min(255, color[1] + tone);
      pixels[offset + 2] = Math.min(255, color[2] + tone);
    }
  }
  return pixels;
}

function encodePng(wide, high, pixels) {
  const spec = Buffer.alloc(13);
  spec.writeUInt32BE(wide, 0);
  spec.writeUInt32BE(high, 4);
  spec[8] = 8;
  spec[9] = 2;
  return Buffer.concat([
    headerSignature,
    chunk('IHDR', spec),
    chunk('IDAT', deflateSync(pixels, { level: 6 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

export function proofFigure(key, edition, representation = 'plate') {
  const id = [key, edition, representation].join(':');
  if (!cache.has(id)) {
    const [width, height] = representation === 'detail' ? [1180, 720] : [420, 246];
    const pixels = drawBytes(key, edition === 'amended', width, height, representation);
    cache.set(id, encodePng(width, height, pixels));
  }
  return cache.get(id);
}
