import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export interface DecodedPng {
  width: number;
  height: number;
  bitDepth: number;
  colorType: number;
  rgba: Uint8Array;
}

export interface RgbaPixel {
  r: number;
  g: number;
  b: number;
  a: number;
}

export interface AuditedCorner extends RgbaPixel {
  name: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  x: number;
  y: number;
}

export interface CornerAuditResult {
  allOpaque: boolean;
  anyPureBlack: boolean;
  anyNearBlack: boolean;
  corners: AuditedCorner[];
}

export interface AdaptiveSafeZoneOptions {
  alphaThreshold?: number;
  safeRadiusPx?: number;
}

export interface AdaptiveSafeZoneResult {
  width: number;
  height: number;
  centerX: number;
  centerY: number;
  safeRadiusPx: number;
  totalVisiblePixels: number;
  outsideSafeZonePixels: number;
  outsideSafeZoneRatio: number;
  maxVisibleRadiusPx: number;
  bbox: { minX: number; minY: number; maxX: number; maxY: number } | null;
}

export function resolveRackouRoot(): string {
  const cwd = process.cwd();
  if (fs.existsSync(path.join(cwd, 'app.config.json'))) {
    return cwd;
  }
  const nested = path.join(cwd, 'rackou');
  if (fs.existsSync(path.join(nested, 'app.config.json'))) {
    return nested;
  }
  return '/home/antigravity/rackou';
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

function samplesPerPixel(colorType: number): number {
  switch (colorType) {
    case 0:
      return 1; // Grayscale
    case 2:
      return 3; // RGB
    case 3:
      return 1; // Indexed palette
    case 4:
      return 2; // Grayscale + Alpha
    case 6:
      return 4; // RGBA
    default:
      throw new Error(`Unsupported PNG colorType: ${colorType}`);
  }
}

function scaleSampleTo8Bit(value: number, bitDepth: number): number {
  if (bitDepth === 8) return value;
  if (bitDepth === 16) return value >> 8;
  const maxVal = (1 << bitDepth) - 1;
  return Math.round((value * 255) / maxVal);
}

export function decodePngFile(filePath: string): DecodedPng {
  const buffer = fs.readFileSync(filePath);
  return decodePngBuffer(buffer);
}

export function decodePngBuffer(buffer: Buffer): DecodedPng {
  if (buffer.length < 33 || !buffer.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new Error('Invalid PNG signature');
  }

  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  let hasIhdr = false;
  let palette: Uint8Array | null = null;
  let transparency: Uint8Array | null = null;
  const idatChunks: Buffer[] = [];

  while (offset + 12 <= buffer.length) {
    const chunkLength = buffer.readUInt32BE(offset);
    const chunkType = buffer.subarray(offset + 4, offset + 8).toString('ascii');
    const dataStart = offset + 8;
    const dataEnd = dataStart + chunkLength;
    if (dataEnd + 4 > buffer.length) {
      throw new Error(`Truncated PNG chunk: ${chunkType}`);
    }
    const chunkData = buffer.subarray(dataStart, dataEnd);

    if (chunkType === 'IHDR') {
      if (chunkLength !== 13) {
        throw new Error(`Invalid IHDR length: ${chunkLength}`);
      }
      width = chunkData.readUInt32BE(0);
      height = chunkData.readUInt32BE(4);
      bitDepth = chunkData[8] ?? 0;
      colorType = chunkData[9] ?? 0;
      const compression = chunkData[10] ?? 0;
      const filterMethod = chunkData[11] ?? 0;
      interlace = chunkData[12] ?? 0;
      if (compression !== 0 || filterMethod !== 0) {
        throw new Error(`Unsupported PNG compression/filter method: ${compression}/${filterMethod}`);
      }
      if (interlace !== 0) {
        throw new Error(`Interlaced PNGs are not supported (interlace=${interlace})`);
      }
      hasIhdr = true;
    } else if (chunkType === 'PLTE') {
      palette = new Uint8Array(chunkData);
    } else if (chunkType === 'tRNS') {
      transparency = new Uint8Array(chunkData);
    } else if (chunkType === 'IDAT') {
      idatChunks.push(chunkData);
    } else if (chunkType === 'IEND') {
      break;
    }

    offset = dataEnd + 4;
  }

  if (!hasIhdr || width <= 0 || height <= 0) {
    throw new Error('Missing or invalid PNG IHDR chunk');
  }
  if (idatChunks.length === 0) {
    throw new Error('Missing PNG IDAT chunk');
  }

  const spp = samplesPerPixel(colorType);
  const bitsPerPixel = spp * bitDepth;
  const bytesPerPixel = Math.max(1, Math.ceil(bitsPerPixel / 8));
  const scanlineBytes = Math.ceil((width * bitsPerPixel) / 8);

  const rawCompressed = Buffer.concat(idatChunks);
  const inflated = zlib.inflateSync(rawCompressed);
  const expectedLength = height * (1 + scanlineBytes);
  if (inflated.length < expectedLength) {
    throw new Error(`Inflated PNG data too short: got ${inflated.length}, expected ${expectedLength}`);
  }

  const reconstructed = new Uint8Array(height * scanlineBytes);
  for (let y = 0; y < height; y++) {
    const srcRowStart = y * (1 + scanlineBytes);
    const filterType = inflated[srcRowStart] ?? 0;
    const dstRowStart = y * scanlineBytes;
    const prevRowStart = (y - 1) * scanlineBytes;

    for (let i = 0; i < scanlineBytes; i++) {
      const x = inflated[srcRowStart + 1 + i] ?? 0;
      const a = i >= bytesPerPixel ? (reconstructed[dstRowStart + i - bytesPerPixel] ?? 0) : 0;
      const b = y > 0 ? (reconstructed[prevRowStart + i] ?? 0) : 0;
      const c = y > 0 && i >= bytesPerPixel ? (reconstructed[prevRowStart + i - bytesPerPixel] ?? 0) : 0;

      let value = x;
      switch (filterType) {
        case 0:
          value = x;
          break;
        case 1:
          value = (x + a) & 0xff;
          break;
        case 2:
          value = (x + b) & 0xff;
          break;
        case 3:
          value = (x + ((a + b) >> 1)) & 0xff;
          break;
        case 4:
          value = (x + paethPredictor(a, b, c)) & 0xff;
          break;
        default:
          throw new Error(`Unsupported PNG scanline filter type: ${filterType}`);
      }
      reconstructed[dstRowStart + i] = value;
    }
  }

  const rgba = new Uint8Array(width * height * 4);
  const transGray =
    colorType === 0 && transparency && transparency.length >= 2
      ? ((transparency[0] ?? 0) << 8) | (transparency[1] ?? 0)
      : null;
  const transRgb =
    colorType === 2 && transparency && transparency.length >= 6
      ? [
          ((transparency[0] ?? 0) << 8) | (transparency[1] ?? 0),
          ((transparency[2] ?? 0) << 8) | (transparency[3] ?? 0),
          ((transparency[4] ?? 0) << 8) | (transparency[5] ?? 0),
        ]
      : null;

  for (let y = 0; y < height; y++) {
    const rowStart = y * scanlineBytes;
    for (let x = 0; x < width; x++) {
      const dstIdx = (y * width + x) * 4;

      if (colorType === 3) {
        if (!palette) {
          throw new Error('Indexed PNG missing PLTE chunk');
        }
        let paletteIdx = 0;
        if (bitDepth === 8) {
          paletteIdx = reconstructed[rowStart + x] ?? 0;
        } else {
          const bitOffset = x * bitDepth;
          const byteVal = reconstructed[rowStart + (bitOffset >> 3)] ?? 0;
          const shift = 8 - bitDepth - (bitOffset & 7);
          paletteIdx = (byteVal >> shift) & ((1 << bitDepth) - 1);
        }
        rgba[dstIdx] = palette[paletteIdx * 3] ?? 0;
        rgba[dstIdx + 1] = palette[paletteIdx * 3 + 1] ?? 0;
        rgba[dstIdx + 2] = palette[paletteIdx * 3 + 2] ?? 0;
        rgba[dstIdx + 3] = transparency && paletteIdx < transparency.length ? (transparency[paletteIdx] ?? 255) : 255;
      } else if (colorType === 6) {
        if (bitDepth === 8) {
          const srcIdx = rowStart + x * 4;
          rgba[dstIdx] = reconstructed[srcIdx] ?? 0;
          rgba[dstIdx + 1] = reconstructed[srcIdx + 1] ?? 0;
          rgba[dstIdx + 2] = reconstructed[srcIdx + 2] ?? 0;
          rgba[dstIdx + 3] = reconstructed[srcIdx + 3] ?? 255;
        } else if (bitDepth === 16) {
          const srcIdx = rowStart + x * 8;
          rgba[dstIdx] = reconstructed[srcIdx] ?? 0;
          rgba[dstIdx + 1] = reconstructed[srcIdx + 2] ?? 0;
          rgba[dstIdx + 2] = reconstructed[srcIdx + 4] ?? 0;
          rgba[dstIdx + 3] = reconstructed[srcIdx + 6] ?? 255;
        } else {
          throw new Error(`Unsupported RGBA bitDepth: ${bitDepth}`);
        }
      } else if (colorType === 2) {
        if (bitDepth === 8) {
          const srcIdx = rowStart + x * 3;
          const r = reconstructed[srcIdx] ?? 0;
          const g = reconstructed[srcIdx + 1] ?? 0;
          const b = reconstructed[srcIdx + 2] ?? 0;
          const isTrans = transRgb !== null && r === transRgb[0] && g === transRgb[1] && b === transRgb[2];
          rgba[dstIdx] = r;
          rgba[dstIdx + 1] = g;
          rgba[dstIdx + 2] = b;
          rgba[dstIdx + 3] = isTrans ? 0 : 255;
        } else if (bitDepth === 16) {
          const srcIdx = rowStart + x * 6;
          const r16 = ((reconstructed[srcIdx] ?? 0) << 8) | (reconstructed[srcIdx + 1] ?? 0);
          const g16 = ((reconstructed[srcIdx + 2] ?? 0) << 8) | (reconstructed[srcIdx + 3] ?? 0);
          const b16 = ((reconstructed[srcIdx + 4] ?? 0) << 8) | (reconstructed[srcIdx + 5] ?? 0);
          const isTrans = transRgb !== null && r16 === transRgb[0] && g16 === transRgb[1] && b16 === transRgb[2];
          rgba[dstIdx] = r16 >> 8;
          rgba[dstIdx + 1] = g16 >> 8;
          rgba[dstIdx + 2] = b16 >> 8;
          rgba[dstIdx + 3] = isTrans ? 0 : 255;
        } else {
          throw new Error(`Unsupported RGB bitDepth: ${bitDepth}`);
        }
      } else if (colorType === 0) {
        let rawVal = 0;
        if (bitDepth === 8) {
          rawVal = reconstructed[rowStart + x] ?? 0;
        } else if (bitDepth === 16) {
          const srcIdx = rowStart + x * 2;
          rawVal = ((reconstructed[srcIdx] ?? 0) << 8) | (reconstructed[srcIdx + 1] ?? 0);
        } else {
          const bitOffset = x * bitDepth;
          const byteVal = reconstructed[rowStart + (bitOffset >> 3)] ?? 0;
          const shift = 8 - bitDepth - (bitOffset & 7);
          rawVal = (byteVal >> shift) & ((1 << bitDepth) - 1);
        }
        const v = scaleSampleTo8Bit(rawVal, bitDepth);
        const isTrans = transGray !== null && rawVal === transGray;
        rgba[dstIdx] = v;
        rgba[dstIdx + 1] = v;
        rgba[dstIdx + 2] = v;
        rgba[dstIdx + 3] = isTrans ? 0 : 255;
      } else if (colorType === 4) {
        if (bitDepth === 8) {
          const srcIdx = rowStart + x * 2;
          const v = reconstructed[srcIdx] ?? 0;
          const a = reconstructed[srcIdx + 1] ?? 255;
          rgba[dstIdx] = v;
          rgba[dstIdx + 1] = v;
          rgba[dstIdx + 2] = v;
          rgba[dstIdx + 3] = a;
        } else if (bitDepth === 16) {
          const srcIdx = rowStart + x * 4;
          const v = reconstructed[srcIdx] ?? 0;
          const a = reconstructed[srcIdx + 2] ?? 255;
          rgba[dstIdx] = v;
          rgba[dstIdx + 1] = v;
          rgba[dstIdx + 2] = v;
          rgba[dstIdx + 3] = a;
        } else {
          throw new Error(`Unsupported Grayscale+Alpha bitDepth: ${bitDepth}`);
        }
      }
    }
  }

  return { width, height, bitDepth, colorType, rgba };
}

export function getRgbaPixel(png: DecodedPng, x: number, y: number): RgbaPixel {
  if (x < 0 || x >= png.width || y < 0 || y >= png.height) {
    throw new RangeError(`Pixel (${x}, ${y}) out of bounds for ${png.width}x${png.height} PNG`);
  }
  const idx = (y * png.width + x) * 4;
  return {
    r: png.rgba[idx] ?? 0,
    g: png.rgba[idx + 1] ?? 0,
    b: png.rgba[idx + 2] ?? 0,
    a: png.rgba[idx + 3] ?? 0,
  };
}

export function auditFullBleedCorners(png: DecodedPng, nearBlackMaxChannel = 5): CornerAuditResult {
  const coords: Array<{ name: AuditedCorner['name']; x: number; y: number }> = [
    { name: 'top-left', x: 0, y: 0 },
    { name: 'top-right', x: png.width - 1, y: 0 },
    { name: 'bottom-left', x: 0, y: png.height - 1 },
    { name: 'bottom-right', x: png.width - 1, y: png.height - 1 },
  ];

  const corners: AuditedCorner[] = coords.map((pt) => {
    const px = getRgbaPixel(png, pt.x, pt.y);
    return { ...pt, ...px };
  });

  const allOpaque = corners.every((c) => c.a === 255);
  const anyPureBlack = corners.some((c) => c.r === 0 && c.g === 0 && c.b === 0);
  const anyNearBlack = corners.some((c) => Math.max(c.r, c.g, c.b) <= nearBlackMaxChannel);

  return {
    allOpaque,
    anyPureBlack,
    anyNearBlack,
    corners,
  };
}

export function auditAdaptiveSafeZone(
  png: DecodedPng,
  options: AdaptiveSafeZoneOptions = {},
): AdaptiveSafeZoneResult {
  const alphaThreshold = options.alphaThreshold ?? 16;
  const centerX = png.width / 2;
  const centerY = png.height / 2;
  const safeRadiusPx = options.safeRadiusPx ?? (png.width * 66) / 108 / 2;

  let totalVisiblePixels = 0;
  let outsideSafeZonePixels = 0;
  let maxVisibleRadiusPx = 0;
  let minX = png.width;
  let minY = png.height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < png.height; y++) {
    for (let x = 0; x < png.width; x++) {
      const alpha = png.rgba[(y * png.width + x) * 4 + 3] ?? 0;
      if (alpha > alphaThreshold) {
        totalVisiblePixels += 1;
        const radius = Math.hypot(x + 0.5 - centerX, y + 0.5 - centerY);
        if (radius > maxVisibleRadiusPx) {
          maxVisibleRadiusPx = radius;
        }
        if (radius > safeRadiusPx) {
          outsideSafeZonePixels += 1;
        }
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  return {
    width: png.width,
    height: png.height,
    centerX,
    centerY,
    safeRadiusPx,
    totalVisiblePixels,
    outsideSafeZonePixels,
    outsideSafeZoneRatio: totalVisiblePixels > 0 ? outsideSafeZonePixels / totalVisiblePixels : 0,
    maxVisibleRadiusPx,
    bbox: totalVisiblePixels > 0 ? { minX, minY, maxX, maxY } : null,
  };
}

export function countDistinctSampledColors(png: DecodedPng, step = 4): number {
  const safeStep = Math.max(1, step);
  const colors = new Set<number>();
  for (let y = 0; y < png.height; y += safeStep) {
    for (let x = 0; x < png.width; x += safeStep) {
      const idx = (y * png.width + x) * 4;
      const r = png.rgba[idx] ?? 0;
      const g = png.rgba[idx + 1] ?? 0;
      const b = png.rgba[idx + 2] ?? 0;
      const a = png.rgba[idx + 3] ?? 0;
      const packed = ((r << 24) | (g << 16) | (b << 8) | a) >>> 0;
      colors.add(packed);
    }
  }
  return colors.size;
}
