import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

function crc32(buffer) {
  let crc = ~0;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return ~crc >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, checksum]);
}

function png(size, paint) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y += 1) {
    const row = y * (size * 4 + 1);
    raw[row] = 0;
    for (let x = 0; x < size; x += 1) {
      const [r, g, b, a] = paint(x + 0.5, y + 0.5, size);
      const index = row + 1 + x * 4;
      raw[index] = r;
      raw[index + 1] = g;
      raw[index + 2] = b;
      raw[index + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function insideRound(x, y, size, radius) {
  const margin = 0;
  const right = size - margin;
  const bottom = size - margin;
  const left = margin;
  const top = margin;
  if (x < left || y < top || x > right || y > bottom) return false;
  const cx = x < left + radius ? left + radius : x > right - radius ? right - radius : x;
  const cy = y < top + radius ? top + radius : y > bottom - radius ? bottom - radius : y;
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= radius * radius;
}

function paintIcon(x, y, size, mode) {
  if (mode === "background") return [14, 124, 102, 255];
  const radius = size * 0.22;
  const onMark = () => {
    const left = size * 0.28;
    const thick = Math.max(2, size * 0.1);
    const top = size * 0.26;
    const bottom = size * 0.74;
    const ink = [255, 253, 248, 255];
    if (x >= left && x <= left + thick && y >= top && y <= bottom) return ink;
    if (x >= left && x <= size * 0.5 && y >= bottom - thick && y <= bottom) return ink;
    const boxX = size * 0.58;
    const boxW = size * 0.14;
    const boxH = size * 0.09;
    for (const start of [0.3, 0.46, 0.62]) {
      const boxY = size * start;
      if (x >= boxX && x <= boxX + boxW && y >= boxY && y <= boxY + boxH) return [232, 184, 92, 255];
    }
    return null;
  };
  const mark = onMark();
  if (mode === "solid") {
    if (!insideRound(x, y, size, radius)) return [0, 0, 0, 0];
    return mark ?? [14, 124, 102, 255];
  }
  return mark ?? [0, 0, 0, 0];
}

function write(file, size, mode) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, png(size, (x, y, side) => paintIcon(x, y, side, mode)));
}

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
for (const size of [16, 32, 48, 128]) {
  write(path.join(root, `chrome-extension/icons/icon${size}.png`), size, "solid");
}
write(path.join(root, "mobile-app/assets/icon.png"), 1024, "solid");
write(path.join(root, "mobile-app/assets/android-icon-foreground.png"), 1024, "mark");
write(path.join(root, "mobile-app/assets/android-icon-monochrome.png"), 1024, "mark");
write(path.join(root, "mobile-app/assets/android-icon-background.png"), 1024, "background");
write(path.join(root, "mobile-app/assets/favicon.png"), 48, "solid");
console.log("icons written");
