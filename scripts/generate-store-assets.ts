import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

interface TextOptions {
  size?: number;
  weight?: number;
  fill?: string;
  anchor?: string;
  opacity?: number;
}

interface RectOptions {
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  radius?: number;
  opacity?: number;
}

interface CircleOptions {
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  opacity?: number;
}

const rootDir = path.resolve(import.meta.dirname, '..');
const outDir = path.join(rootDir, 'store-assets');

fs.mkdirSync(outDir, { recursive: true });

function esc(value: string | number): string {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function text(x: number, y: number, value: string, options: TextOptions = {}): string {
  const {
    size = 18,
    weight = 500,
    fill = '#f5f0e8',
    anchor = 'start',
    opacity = 1
  } = options;
  return `<text x="${x}" y="${y}" font-family="Inter, Arial, sans-serif" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" opacity="${opacity}">${esc(value)}</text>`;
}

function rect(x: number, y: number, width: number, height: number, options: RectOptions = {}): string {
  const {
    fill = 'none',
    stroke = 'none',
    strokeWidth = 1,
    radius = 0,
    opacity = 1
  } = options;
  return `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}" opacity="${opacity}"/>`;
}

function circle(cx: number, cy: number, r: number, options: CircleOptions = {}): string {
  const { fill = 'none', stroke = 'none', strokeWidth = 1, opacity = 1 } = options;
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}" opacity="${opacity}"/>`;
}

function appIcon(x: number, y: number, size: number): string {
  const scale = size / 512;
  return [
    `<g transform="translate(${x} ${y}) scale(${scale})">`,
    '<rect width="512" height="512" rx="100" fill="#f4f1ea"/>',
    '<rect x="62" y="76" width="388" height="360" rx="58" fill="#2d3138"/>',
    '<rect x="95" y="114" width="94" height="284" rx="30" fill="#b88952"/>',
    '<path d="M121 159h42v126l-21-18-21 18V159z" fill="#f4f1ea"/>',
    '<rect x="226" y="138" width="158" height="31" rx="15.5" fill="#f4f1ea"/>',
    '<rect x="226" y="206" width="178" height="31" rx="15.5" fill="#5b8def"/>',
    '<rect x="226" y="274" width="126" height="31" rx="15.5" fill="#e66b5b"/>',
    '<rect x="226" y="342" width="151" height="31" rx="15.5" fill="#aeb4bd"/>',
    '</g>'
  ].join('');
}

function folderIcon(x: number, y: number, color: string = '#c69b5d'): string {
  return [
    rect(x, y + 4, 16, 11, { fill: color, radius: 2 }),
    rect(x, y + 2, 8, 5, { fill: color, radius: 2 })
  ].join('');
}

function smallFavicon(x: number, y: number, label: string, color: string): string {
  return [
    circle(x + 8, y + 8, 8, { fill: color }),
    text(x + 8, y + 12, label.slice(0, 1), { size: 10, weight: 800, fill: '#ffffff', anchor: 'middle' })
  ].join('');
}

function folderRows(x: number, y: number, rows: ReadonlyArray<readonly [string, boolean?]>, textMain: string, textMuted: string, accent: string): string[] {
  const parts: string[] = [];
  rows.forEach(([label], index) => {
    const yy = y + index * 24;
    parts.push(folderIcon(x + 24, yy, accent));
    parts.push(text(x + 48, yy + 16, label, { size: 11, weight: 700, fill: textMain }));
  });
  return parts;
}

function bookmarkRows(x: number, y: number, rows: ReadonlyArray<readonly [string, string, string]>, textMain: string, textMuted: string): string[] {
  const parts: string[] = [];
  rows.forEach(([label, initial, color], index) => {
    const yy = y + index * 24;
    parts.push(smallFavicon(x + 24, yy, initial, color));
    parts.push(text(x + 48, yy + 13, label, { size: 11, weight: 600, fill: textMain }));
  });
  return parts;
}

function smallTile(): string {
  const w = 440;
  const h = 280;
  return svg(w, h, [
    rect(0, 0, w, h, { fill: '#2f2924' }),
    rect(24, 24, 392, 232, { fill: '#f6efe8', radius: 22 }),
    appIcon(48, 48, 46),
    text(104, 80, 'WideMark', { size: 32, weight: 900, fill: '#332821' }),
    text(50, 126, 'Bookmarks in a', { size: 30, weight: 850, fill: '#332821' }),
    text(50, 160, 'clean side panel', { size: 30, weight: 850, fill: '#332821' }),
    text(52, 198, 'Browse. Search. Organize.', { size: 16, weight: 650, fill: '#776557' }),
    rect(314, 58, 74, 150, { fill: '#181316', radius: 10 }),
    rect(324, 76, 54, 8, { fill: '#c69b5d', radius: 3 }),
    rect(324, 100, 42, 8, { fill: '#c69b5d', radius: 3 }),
    rect(324, 124, 50, 8, { fill: '#c69b5d', radius: 3 }),
    rect(324, 148, 38, 8, { fill: '#e8ded3', radius: 3 }),
    rect(324, 172, 46, 8, { fill: '#e8ded3', radius: 3 })
  ].join(''));
}

function marqueeTile(): string {
  const w = 1400;
  const h = 560;
  return svg(w, h, [
    rect(0, 0, w, h, { fill: '#2f2924' }),
    rect(50, 52, 1300, 456, { fill: '#f6efe8', radius: 34 }),
    appIcon(96, 92, 64),
    text(174, 136, 'WideMark', { size: 48, weight: 900, fill: '#332821' }),
    text(96, 220, 'A compact Chrome side panel', { size: 54, weight: 900, fill: '#332821' }),
    text(98, 276, 'for bookmarks that stay organized.', { size: 44, weight: 850, fill: '#332821' }),
    text(100, 344, 'Browse, search, drag, style, and find duplicate bookmark URLs locally.', { size: 24, weight: 600, fill: '#756458' }),
    rect(930, 90, 318, 380, { fill: '#171316', radius: 22 }),
    rect(956, 120, 118, 12, { fill: '#e8ded3', radius: 4 }),
    rect(956, 158, 242, 34, { fill: '#201b20', stroke: '#4f7ee8', radius: 10 }),
    text(974, 180, 'Search bookmarks...', { size: 15, fill: '#9f958d' }),
    ...folderRows(946, 222, [['Work'], ['Research'], ['Travel'], ['Design']], '#f4ece3', '#b8aaa0', '#c69b5d'),
    ...bookmarkRows(946, 338, [['Docs', 'D', '#3f7ee8'], ['Mail', 'M', '#d94848'], ['Notes', 'N', '#7c5cff']], '#f4ece3', '#b8aaa0')
  ].join(''));
}

function svg(width: number, height: number, content: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  ${rect(0, 0, width, height, { fill: '#ffffff' })}
  ${content}
</svg>`;
}

const assets: Array<[string, number, number, string]> = [
  ['promo-small-440x280', 440, 280, smallTile()],
  ['promo-marquee-1400x560', 1400, 560, marqueeTile()]
];

assets.forEach(([name, width, height, content]) => {
  const svgPath = path.join(outDir, `${name}.svg`);
  const pngPath = path.join(outDir, `${name}.png`);
  fs.writeFileSync(svgPath, content, 'utf8');
  execFileSync('convert', [
    '-background', 'white',
    svgPath,
    '-alpha', 'remove',
    '-alpha', 'off',
    '-resize', `${width}x${height}!`,
    pngPath
  ], { stdio: 'inherit' });
  console.log(`Created ${path.relative(rootDir, pngPath)}`);
});
