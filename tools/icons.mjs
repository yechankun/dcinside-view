import { deflateSync } from 'node:zlib';
import { mkdir, writeFile } from 'node:fs/promises';

function crc32(data) {
  let crc = -1;
  for (const byte of data) { crc ^= byte; for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1)); }
  return (crc ^ -1) >>> 0;
}
function chunk(type, data) {
  const name = Buffer.from(type);
  const output = Buffer.alloc(12 + data.length);
  output.writeUInt32BE(data.length, 0); name.copy(output, 4); data.copy(output, 8);
  output.writeUInt32BE(crc32(Buffer.concat([name, data])), 8 + data.length);
  return output;
}
function pixel(x, y) {
  const rx = Math.max(Math.abs(x - 64) - 36, 0), ry = Math.max(Math.abs(y - 64) - 36, 0);
  if (rx * rx + ry * ry > 26 * 26) return [0, 0, 0, 0];
  // The split view remains recognizable at 16px. Three list rows on the
  // left align with the open page on the right.
  const blue = [34, 74, 193, 255], white = [255, 255, 255, 255];
  const row = [40, 64, 88].find(center => Math.hypot(Math.max(Math.abs(x - 36) - 9, 0), y - center) <= 6);
  if (row) return row === 64 ? white : [173, 201, 255, 255];

  const dx = Math.max(Math.abs(x - 84) - 16, 0);
  const dy = Math.max(Math.abs(y - 64) - 28, 0);
  if (dx * dx + dy * dy > 8 * 8 || x - y > 64) return blue;
  if (x >= 91 && y <= 45) return [166, 198, 255, 255];
  return white;
}
export function png(size, padding = 0) {
  const scan = Buffer.alloc(size * (1 + size * 4));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const rgba = [0, 0, 0, 0];
    for (let sy = 0; sy < 4; sy++) for (let sx = 0; sx < 4; sx++) {
      const scale = 128 / (size - padding * 2);
      const sample = pixel((x - padding + (sx + .5) / 4) * scale, (y - padding + (sy + .5) / 4) * scale);
      for (let c = 0; c < 4; c++) rgba[c] += sample[c] / 16;
    }
    for (let c = 0; c < 4; c++) scan[y * (1 + size * 4) + 1 + x * 4 + c] = Math.round(rgba[c]);
  }
  const header = Buffer.alloc(13); header.writeUInt32BE(size, 0); header.writeUInt32BE(size, 4); header[8] = 8; header[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', deflateSync(scan)), chunk('IEND', Buffer.alloc(0))]);
}
export async function icons(directory) {
  await mkdir(directory, { recursive: true });
  for (const size of [16, 32, 48, 128]) await writeFile(new URL(`${size}.png`, directory), png(size));
}
