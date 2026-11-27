// Значок-снежинка рисуется кодом, чтобы не носить картинки.
const { nativeImage } = require('electron');

function distanceToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

function createTrayIcon() {
  const size = 32;
  const c = size / 2;
  const lines = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    const at = (r) => [c + Math.cos(a) * r, c + Math.sin(a) * r];
    lines.push([c, c, ...at(14)]);
    for (const side of [-1, 1]) {
      const [x, y] = at(8);
      lines.push([x, y, x + Math.cos(a + side * 0.8) * 5, y + Math.sin(a + side * 0.8) * 5]);
    }
  }
  const mac = process.platform === 'darwin';
  const [r, g, b] = mac ? [0, 0, 0] : [96, 170, 255];
  const pixels = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.min(...lines.map((l) => distanceToSegment(x + 0.5, y + 0.5, ...l)));
      const alpha = Math.max(0, Math.min(1, 1.8 - d));
      // BGRA с предумноженной прозрачностью
      pixels.set([b * alpha, g * alpha, r * alpha, 255 * alpha], (y * size + x) * 4);
    }
  }
  const icon = nativeImage.createFromBitmap(pixels, { width: size, height: size, scaleFactor: 2 });
  if (mac) icon.setTemplateImage(true);
  return icon;
}

module.exports = { createTrayIcon };
