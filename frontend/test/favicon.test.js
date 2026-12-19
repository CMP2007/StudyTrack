import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const frontendDir = dirname(dirname(fileURLToPath(import.meta.url)));
const html = readFileSync(join(frontendDir, 'index.html'), 'utf8');
const svg = readFileSync(join(frontendDir, 'public', 'favicon.svg'), 'utf8');
const ico = readFileSync(join(frontendDir, 'public', 'favicon.ico'));
const ICO_SIZES = [16, 32, 48, 256];
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

describe('icono de StudyTrack', () => {
  it('enlaza el favicon SVG y el ICO desde index.html', () => {
    expect(html).toContain('<link rel="icon" href="/favicon.ico" sizes="any" />');
    expect(html).toContain('<link rel="icon" type="image/svg+xml" href="/favicon.svg" />');
  });

  it('incluye el logotipo SVG con los colores de la aplicación', () => {
    expect(svg).toContain('viewBox="0 0 64 64"');
    expect(svg).toContain('#4F46E5');
    expect(svg).toContain('#22C55E');
  });

  it('incluye un ICO multimesura válido con PNG incrustados', () => {
    expect(ico.readUInt16LE(0)).toBe(0);
    expect(ico.readUInt16LE(2)).toBe(1);
    expect(ico.readUInt16LE(4)).toBe(ICO_SIZES.length);

    const entries = ICO_SIZES.map((_, index) => {
      const entryOffset = 6 + index * 16;
      return {
        width: ico.readUInt8(entryOffset) || 256,
        height: ico.readUInt8(entryOffset + 1) || 256,
        bytes: ico.readUInt32LE(entryOffset + 8),
        imageOffset: ico.readUInt32LE(entryOffset + 12),
      };
    });

    expect(entries.map(({ width }) => width)).toEqual(ICO_SIZES);
    for (const entry of entries) {
      expect(entry.height).toBe(entry.width);
      expect(entry.imageOffset + entry.bytes).toBeLessThanOrEqual(ico.length);
      const signature = Array.from(ico.subarray(entry.imageOffset, entry.imageOffset + PNG_SIGNATURE.length));
      expect(signature).toEqual(PNG_SIGNATURE);
    }
  });
});
