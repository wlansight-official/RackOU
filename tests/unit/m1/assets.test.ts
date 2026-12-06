import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '../../..');

interface DecodedPng {
  width: number;
  height: number;
  bitDepth: number;
  colorType: number;
  getPixel(x: number, y: number): [number, number, number, number];
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePng(filePath: string): DecodedPng {
  const buf = readFileSync(filePath);
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (let i = 0; i < 8; i += 1) {
    if (buf[i] !== signature[i]) {
      throw new Error(`Invalid PNG signature in ${filePath}`);
    }
  }

  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  const idatChunks: Buffer[] = [];

  while (offset < buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
    const data = buf.subarray(offset + 8, offset + 8 + length);
    offset += 12 + length;

    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      break;
    }
  }

  if (bitDepth !== 8) {
    throw new Error(`Unsupported bitDepth ${bitDepth} in ${filePath}`);
  }
  if (interlace !== 0) {
    throw new Error(`Interlaced PNG not supported: ${filePath}`);
  }
  if (colorType !== 2 && colorType !== 6) {
    throw new Error(`Expected RGB(2) or RGBA(6) colorType, got ${colorType} in ${filePath}`);
  }

  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const raw = inflateSync(Buffer.concat(idatChunks));
  const pixels = new Uint8Array(height * stride);

  let prevRow = new Uint8Array(stride);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (stride + 1);
    const filter = raw[rowStart];
    const currRow = pixels.subarray(y * stride, (y + 1) * stride);

    for (let i = 0; i < stride; i += 1) {
      const src = raw[rowStart + 1 + i];
      const left = i >= bpp ? currRow[i - bpp] : 0;
      const up = y > 0 ? prevRow[i] : 0;
      const upLeft = y > 0 && i >= bpp ? prevRow[i - bpp] : 0;

      if (filter === 0) {
        currRow[i] = src;
      } else if (filter === 1) {
        currRow[i] = (src + left) & 0xff;
      } else if (filter === 2) {
        currRow[i] = (src + up) & 0xff;
      } else if (filter === 3) {
        currRow[i] = (src + ((left + up) >> 1)) & 0xff;
      } else if (filter === 4) {
        currRow[i] = (src + paethPredictor(left, up, upLeft)) & 0xff;
      } else {
        throw new Error(`Unknown PNG filter ${filter} in ${filePath}`);
      }
    }
    prevRow = currRow;
  }

  return {
    width,
    height,
    bitDepth,
    colorType,
    getPixel(x: number, y: number): [number, number, number, number] {
      const idx = (y * width + x) * bpp;
      if (bpp === 4) {
        return [pixels[idx], pixels[idx + 1], pixels[idx + 2], pixels[idx + 3]];
      }
      return [pixels[idx], pixels[idx + 1], pixels[idx + 2], 255];
    },
  };
}

describe('M1 Play Store, Android Adaptive & PWA Visual Assets', () => {
  it('generates every required PNG with exact dimensions and color modes', () => {
    const expected: Array<[string, number, number, 'opaque' | 'rgba']> = [
      ['store-assets/play-store-icon-512.png', 512, 512, 'opaque'],
      ['store-assets/app-icon-1024.png', 1024, 1024, 'opaque'],
      ['store-assets/android-adaptive/ic_launcher_foreground.png', 432, 432, 'rgba'],
      ['store-assets/android-adaptive/ic_launcher_background.png', 432, 432, 'opaque'],
      ['store-assets/android-adaptive/ic_launcher_monochrome.png', 432, 432, 'rgba'],
      ['store-assets/android-adaptive/ic_launcher_splash_288.png', 288, 288, 'rgba'],
      ['store-assets/feature-graphic-1024x500.png', 1024, 500, 'opaque'],
      ['public/brand/rackou-logo.png', 1024, 803, 'rgba'],
      ['public/brand/rackou-emblem.png', 462, 497, 'rgba'],
      ['public/icons/icon-512.png', 512, 512, 'opaque'],
      ['public/icons/icon-maskable-512.png', 512, 512, 'opaque'],
      ['public/icons/icon-192.png', 192, 192, 'opaque'],
      ['public/icons/icon-180.png', 180, 180, 'opaque'],
      ['public/icons/favicon-16.png', 16, 16, 'opaque'],
      ['public/icons/favicon-32.png', 32, 32, 'opaque'],
      ['public/icons/favicon-48.png', 48, 48, 'opaque'],
      ['public/icons/favicon-64.png', 64, 64, 'opaque'],
      ['public/icons/favicon-128.png', 128, 128, 'opaque'],
      ['public/icons/favicon-256.png', 256, 256, 'opaque'],
    ];

    for (const [relPath, w, h, mode] of expected) {
      const fullPath = resolve(ROOT, relPath);
      expect(existsSync(fullPath), `Missing asset: ${relPath}`).toBe(true);
      const png = decodePng(fullPath);
      expect(png.width, `${relPath} width`).toBe(w);
      expect(png.height, `${relPath} height`).toBe(h);
      if (mode === 'rgba') {
        expect(png.colorType, `${relPath} must be RGBA`).toBe(6);
      } else {
        expect(png.colorType === 2 || png.colorType === 6).toBe(true);
      }
    }
  });

  it('enforces full-bleed non-black corners and zero baked cyan border on store & web icons', () => {
    const fullBleed = [
      'store-assets/play-store-icon-512.png',
      'store-assets/app-icon-1024.png',
      'store-assets/android-adaptive/ic_launcher_background.png',
      'public/icons/icon-512.png',
      'public/icons/icon-maskable-512.png',
      'public/icons/icon-192.png',
      'public/icons/icon-180.png',
      'store-assets/feature-graphic-1024x500.png',
    ];

    for (const relPath of fullBleed) {
      const png = decodePng(resolve(ROOT, relPath));
      const corners = [
        png.getPixel(0, 0),
        png.getPixel(png.width - 1, 0),
        png.getPixel(0, png.height - 1),
        png.getPixel(png.width - 1, png.height - 1),
      ];
      for (const [r, g, b, a] of corners) {
        expect(a, `${relPath} corner alpha`).toBe(255);
        expect(r + g + b, `${relPath} corner RGB sum`).toBeGreaterThanOrEqual(30);
      }
    }

    for (const relPath of ['store-assets/play-store-icon-512.png', 'store-assets/app-icon-1024.png']) {
      const png = decodePng(resolve(ROOT, relPath));
      const edges = [
        png.getPixel(0, png.height >> 1),
        png.getPixel(png.width - 1, png.height >> 1),
        png.getPixel(png.width >> 1, 0),
        png.getPixel(png.width >> 1, png.height - 1),
      ];
      for (const [, g, b] of edges) {
        expect(g, `${relPath} edge green`).toBeLessThan(80);
        expect(b, `${relPath} edge blue`).toBeLessThan(90);
      }
    }
  });

  it('keeps 100% of Android adaptive foreground pixels strictly within safe-zone r <= 132px', () => {
    const png = decodePng(resolve(ROOT, 'store-assets/android-adaptive/ic_launcher_foreground.png'));
    const cx = 215.5;
    const cy = 215.5;
    let visibleCount = 0;
    let maxR = 0;

    for (let y = 0; y < png.height; y += 1) {
      for (let x = 0; x < png.width; x += 1) {
        const [, , , a] = png.getPixel(x, y);
        if (a > 0) {
          visibleCount += 1;
          const r = Math.hypot(x - cx, y - cy);
          if (r > maxR) maxR = r;
        }
      }
    }

    expect(visibleCount).toBeGreaterThan(10_000);
    expect(maxR).toBeLessThanOrEqual(132.0);
  });

  it('keeps 100% of Android 13+ monochrome pixels pure #FFFFFF inside r <= 132px with interior cutouts', () => {
    const png = decodePng(resolve(ROOT, 'store-assets/android-adaptive/ic_launcher_monochrome.png'));
    const cx = 215.5;
    const cy = 215.5;
    let visibleCount = 0;
    let maxR = 0;
    let nonWhiteCount = 0;
    let innerCutouts = 0;
    let innerSolid = 0;

    for (let y = 0; y < png.height; y += 1) {
      for (let x = 0; x < png.width; x += 1) {
        const [r, g, b, a] = png.getPixel(x, y);
        const dist = Math.hypot(x - cx, y - cy);
        if (a > 0) {
          visibleCount += 1;
          if (dist > maxR) maxR = dist;
          if (r !== 255 || g !== 255 || b !== 255) {
            nonWhiteCount += 1;
          }
        }
        if (dist <= 90.0) {
          if (a === 0) innerCutouts += 1;
          else if (a >= 240) innerSolid += 1;
        }
      }
    }

    expect(visibleCount).toBeGreaterThan(10_000);
    expect(maxR).toBeLessThanOrEqual(132.0);
    expect(nonWhiteCount).toBe(0);
    expect(innerCutouts).toBeGreaterThan(2000);
    expect(innerSolid).toBeGreaterThan(1000);
  });

  it('keeps 100% of Android 12+ splash pixels strictly within safe-zone r <= 80px', () => {
    const png = decodePng(resolve(ROOT, 'store-assets/android-adaptive/ic_launcher_splash_288.png'));
    const cx = 143.5;
    const cy = 143.5;
    let visibleCount = 0;
    let maxR = 0;

    for (let y = 0; y < png.height; y += 1) {
      for (let x = 0; x < png.width; x += 1) {
        const [, , , a] = png.getPixel(x, y);
        if (a > 0) {
          visibleCount += 1;
          const r = Math.hypot(x - cx, y - cy);
          if (r > maxR) maxR = r;
        }
      }
    }

    expect(visibleCount).toBeGreaterThan(4000);
    expect(maxR).toBeLessThanOrEqual(80.0);
  });

  it('validates public/manifest.webmanifest structure and icon file integrity', () => {
    const manifestPath = resolve(ROOT, 'public/manifest.webmanifest');
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
      name: string;
      short_name: string;
      display: string;
      icons: Array<{ src: string; sizes: string; purpose: string }>;
    };

    expect(manifest.name).toBe('RackÓU');
    expect(manifest.short_name).toBe('RackÓU');
    expect(manifest.display).toBe('standalone');
    expect(manifest.icons.some((i) => i.sizes === '192x192' && i.purpose === 'any')).toBe(true);
    expect(manifest.icons.some((i) => i.sizes === '512x512' && i.purpose === 'any')).toBe(true);
    expect(manifest.icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable')).toBe(true);

    for (const icon of manifest.icons) {
      const normalized = icon.src.replace(/^\.?\//, '');
      const fullPath = resolve(ROOT, 'public', normalized);
      expect(existsSync(fullPath), `Manifest icon missing: ${icon.src}`).toBe(true);
      const png = decodePng(fullPath);
      const [wStr, hStr] = icon.sizes.split('x');
      expect(png.width).toBe(Number(wStr));
      expect(png.height).toBe(Number(hStr));
    }
  });
});
