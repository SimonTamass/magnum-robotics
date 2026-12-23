// WebP sizes for the offline presentation. Original PNGs stay unchanged.
import { readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const media = {
  "robot-asistenta": {
    "w": 1000,
    "h": 1000,
    "widths": [
      320,
      640,
      1000
    ],
    "temp": false,
    "part": 0.297
  },
  "robot-componente": {
    "w": 1000,
    "h": 1000,
    "widths": [
      320,
      640,
      1000
    ],
    "temp": false,
    "part": 0.674
  },
  "robot-curatenie": {
    "w": 1000,
    "h": 1000,
    "widths": [
      320,
      640,
      1000
    ],
    "temp": false,
    "part": 0.704
  },
  "robot-inspectie": {
    "w": 1000,
    "h": 1000,
    "widths": [
      320,
      640,
      1000
    ],
    "temp": false,
    "part": 0.545
  },
  "robot-livrare": {
    "w": 1000,
    "h": 1000,
    "widths": [
      320,
      640,
      1000
    ],
    "temp": false,
    "part": 0.373
  },
  "robot-transport": {
    "w": 1000,
    "h": 1000,
    "widths": [
      320,
      640,
      1000
    ],
    "temp": false,
    "part": 0.92
  }
};
const eyes = {};
const names = ["hero-desktop","hero-mobil","lume-livrare","lume-curatenie","lume-asistenta","lume-inspectie","lume-componente","lume-toate","scena-hoteluri","card-hoteluri","scena-clinici","card-clinici","scena-logistica","card-logistica","detaliu-livrare","detaliu-transport","detaliu-curatenie","detaliu-asistenta","detaliu-inspectie","detaliu-componente","video"];
for (const name of names) {
  const input = 'kepek-chatgpt/' + name;
  const isHero = name.startsWith('hero');
  if (isHero) eyes[name] = JSON.parse(await readFile(input + '.json', 'utf8'));
  const picture = sharp(input + '.png');
  const { width: w, height: h } = await picture.metadata();
  const widths = [...new Set([...(w < h ? [480,800] : w === h ? [320,700] : [900,1200]), w])].filter(width => width <= w);
  for (const width of widths) {
    await picture.clone().resize({ width, withoutEnlargement: true }).webp({quality:isHero ? 91 : 86}).toFile('public/img/' + name + '-' + width + '.webp');
  }
  media[name] = { w, h, widths, temp:false };
}
await writeFile('src/data/media.json',JSON.stringify(media,null,2) + '\n');
await writeFile('src/data/ochi.json',JSON.stringify(eyes,null,2) + '\n');
console.log(names.length + ' campaign images and six product cutouts ready.');
