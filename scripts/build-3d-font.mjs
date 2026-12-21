/**
 * Builds three.js "typeface" JSON files for <Text3D>-style extruded lettering
 * from the original Cinzel / Playfair Display TTF files (SIL Open Font License).
 *
 * Usage: node scripts/build-3d-font.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import opentype from 'opentype.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(__dirname, 'fonts-src');
const OUT = path.join(__dirname, '..', 'src', 'assets', 'fonts');

const round = (n) => Math.round(n * 10) / 10;

function glyphToOutline(glyph, upm) {
  // getPath renders in screen coordinates (y grows downward). Convert back to
  // font units (y up) so three.js can use them directly.
  const p = glyph.getPath(0, 0, upm);
  const tokens = [];
  for (const c of p.commands) {
    switch (c.type) {
      case 'M':
        tokens.push('m', round(c.x), round(upm - c.y));
        break;
      case 'L':
        tokens.push('l', round(c.x), round(upm - c.y));
        break;
      case 'Q':
        tokens.push('q', round(c.x), round(upm - c.y), round(c.x1), round(upm - c.y1));
        break;
      case 'C':
        tokens.push(
          'b',
          round(c.x), round(upm - c.y),
          round(c.x1), round(upm - c.y1),
          round(c.x2), round(upm - c.y2),
        );
        break;
      // 'Z' is implicit — three.js closes each contour loop automatically.
      default:
        break;
    }
  }
  return tokens.join(' ');
}

function build(file, outName, meta) {
  const buf = fs.readFileSync(path.join(SRC, file));
  const font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  const upm = font.unitsPerEm;
  const glyphs = {};
  const chars = [];
  for (let code = 32; code <= 126; code++) chars.push(String.fromCharCode(code));

  let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity;

  for (const ch of chars) {
    const glyph = font.charToGlyph(ch);
    if (!glyph || glyph.index === 0) continue;
    const outline = glyphToOutline(glyph, upm);
    if (!outline) continue;
    glyphs[ch] = {
      ha: round(glyph.advanceWidth),
      x_min: round(glyph.xMin ?? 0),
      x_max: round(glyph.xMax ?? glyph.advanceWidth),
      o: outline,
    };
    if (glyph.xMin != null) {
      xMin = Math.min(xMin, glyph.xMin);
      xMax = Math.max(xMax, glyph.xMax);
      yMin = Math.min(yMin, glyph.yMin);
      yMax = Math.max(yMax, glyph.yMax);
    }
  }

  const data = {
    glyphs,
    familyName: meta.family,
    ascender: round(font.ascender),
    descender: round(font.descender),
    underlinePosition: round(-upm * 0.1),
    underlineThickness: round(upm * 0.05),
    boundingBox: { yMin: round(yMin), xMin: round(xMin), yMax: round(yMax), xMax: round(xMax) },
    resolution: upm,
    original_font_information: {
      format: 0,
      fontFamily: meta.family,
      fontSubfamily: meta.subfamily,
      license: 'SIL Open Font License 1.1',
      source: 'Google Fonts',
    },
    cssFontWeight: meta.weight,
    cssFontFamily: meta.family,
  };

  const target = path.join(OUT, outName);
  fs.writeFileSync(target, JSON.stringify(data));
  console.log(`wrote ${outName}: ${Object.keys(glyphs).length} glyphs, ${(fs.statSync(target).size / 1024).toFixed(1)} kB`);
}

fs.mkdirSync(OUT, { recursive: true });
build('Cinzel-Black.ttf', 'cinzel-3d.json', { family: 'Cinzel', subfamily: 'Black', weight: '900' });
build('PlayfairDisplay-Black.ttf', 'playfair-3d.json', { family: 'Playfair Display', subfamily: 'Black', weight: '900' });

