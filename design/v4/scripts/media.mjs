// WebP méretek a PNG-kből. Forrás elsőbbségi sorrendben: új ChatGPT-képek, saját átmeneti kivágások, a Grafit-változat 21 képe.
// A képernyőkre rajzolt szemek helyét az azonos nevű JSON adja (x, y: a kép %-a, w, h: a szélesség %-a, r: fok).
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import sharp from 'sharp';

const SOURCES = ['kepek-chatgpt', 'kepek-sajat', '../v3-sarga/kepek-chatgpt'];
const media = JSON.parse(await readFile('src/data/media.json', 'utf8'));
const eyes = {}, found = new Map();
for (const folder of SOURCES) for (const file of existsSync(folder) ? await readdir(folder) : []) {
  const name = file.replace(/\.png$/i, '');
  if (file.toLowerCase().endsWith('.png') && !name.startsWith('robot') && !found.has(name)) found.set(name, folder);
}
await Promise.all([...found].map(async ([name, folder]) => {
  const input = folder + '/' + name;
  const large = /^(hero|cap|lume|scena)/.test(name);
  if (existsSync(input + '.json')) eyes[name] = JSON.parse(await readFile(input + '.json', 'utf8'));
  const { width: w, height: h } = await sharp(input + '.png').metadata();
  const widths = [...new Set([...(w < h ? [480, 800] : w === h ? [320, 700] : [900, 1200]), w])].filter(width => width <= w);
  await Promise.all(widths.map(width => sharp(input + '.png').resize({ width }).webp({ quality: large ? 90 : 86 }).toFile(`public/img/${name}-${width}.webp`)));
  media[name] = { w, h, widths, temp: folder === 'kepek-sajat' };
}));
const sorted = object => Object.fromEntries(Object.entries(object).sort(([a], [b]) => a.localeCompare(b)));
await writeFile('src/data/media.json', JSON.stringify(sorted(media), null, 2) + '\n');
await writeFile('src/data/ochi.json', JSON.stringify(sorted(eyes)) + '\n');
console.log(found.size + ' kép, ebből új: ' + ([...found].filter(([, f]) => f === 'kepek-chatgpt').map(([n]) => n).join(', ') || 'még egy sem'));
