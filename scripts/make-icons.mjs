// Gera os PNGs de icone sem dependencia externa: desenha num supersample 4x e
// faz o downsample pra ter borda suave, depois codifica PNG na mao.
//
//   node scripts/make-icons.mjs
//
// Arte: tile roxo da Twitch, tela do player escura e o "AD" minimizado como um
// retangulo branco no canto superior direito -- que e exatamente o que a
// extensao faz.

import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SIZES = [16, 32, 48, 128];
const SS = 4; // fator de supersample

const PURPLE = [0x91, 0x46, 0xff];
const SCREEN = [0x0e, 0x0e, 0x10];
const WHITE = [0xff, 0xff, 0xff];

// ------------------------------------------------------------------ desenho

const insideRoundRect = (x, y, x0, y0, x1, y1, r) => {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.min(Math.max(x, x0 + r), x1 - r);
  const cy = Math.min(Math.max(y, y0 + r), y1 - r);
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= r * r;
};

// u, v normalizados em 0..1. Retorna [r,g,b,a] ou null (transparente).
const sample = (u, v) => {
  if (insideRoundRect(u, v, 0.56, 0.26, 0.82, 0.44, 0.03)) return [...WHITE, 255];
  if (insideRoundRect(u, v, 0.14, 0.22, 0.86, 0.78, 0.05)) return [...SCREEN, 255];
  if (insideRoundRect(u, v, 0.0, 0.0, 1.0, 1.0, 0.22)) return [...PURPLE, 255];
  return [0, 0, 0, 0];
};

const render = (size) => {
  const big = size * SS;
  const out = Buffer.alloc(size * size * 4);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < SS; sy += 1) {
        for (let sx = 0; sx < SS; sx += 1) {
          const u = (x * SS + sx + 0.5) / big;
          const v = (y * SS + sy + 0.5) / big;
          const [pr, pg, pb, pa] = sample(u, v);
          // pre-multiplica pra media de cor nao sangrar o transparente
          r += pr * pa;
          g += pg * pa;
          b += pb * pa;
          a += pa;
        }
      }
      const i = (y * size + x) * 4;
      if (a === 0) {
        out[i] = out[i + 1] = out[i + 2] = out[i + 3] = 0;
      } else {
        out[i] = Math.round(r / a);
        out[i + 1] = Math.round(g / a);
        out[i + 2] = Math.round(b / a);
        out[i + 3] = Math.round(a / (SS * SS));
      }
    }
  }
  return out;
};

// -------------------------------------------------------------- encoder PNG

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

const chunk = (type, data) => {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
};

const encodePng = (size, rgba) => {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y += 1) {
    raw[y * (stride + 1)] = 0; // filter: none
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
};

// -------------------------------------------------------------------- saida

mkdirSync(resolve(ROOT, "icons"), { recursive: true });
for (const size of SIZES) {
  const file = resolve(ROOT, "icons", `icon-${size}.png`);
  writeFileSync(file, encodePng(size, render(size)));
  console.log(`icons/icon-${size}.png`);
}
