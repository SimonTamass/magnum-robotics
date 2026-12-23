import assets from './media.json' with { type: 'json' };
import { applications, categories, type Product } from './site.ts';

export const CONCEPT = 'Randare de concept';
type ImageInfo = { w: number; h: number; widths: number[]; alt: string; concept: boolean; cutout?: boolean; manufacturerImage?: boolean };
const images: Record<string, ImageInfo> = assets;

export function imageInfo(id: string) {
  if (!Object.hasOwn(images, id)) throw new Error('Imagine lipsă: ' + id);
  return images[id];
}

export function imageUrl(id: string, width?: number) {
  const info = imageInfo(id);
  const target = width ?? info.w;
  if (!info.widths.includes(target)) throw new Error(`Dimensiune lipsă: ${id}-${target}`);
  return `/img/${id}-${target}.webp`;
}

export const isConcept = (id: string) => imageInfo(id).concept;
export const picture = (image: string) => ({ image, alt: imageInfo(image).alt });
export const productImage = (product: Product) => picture(product.image);

export function categoryImage(slug: string) {
  const category = categories.find(item => item.slug === slug);
  if (!category) throw new Error('Categorie necunoscută: ' + slug);
  return picture(category.image);
}

export function sceneOf(slug: string) {
  const scene = applications.find(item => item.slug === slug)?.scene;
  if (!scene) throw new Error('Scenă lipsă: ' + slug);
  return {
    ...scene, labels: scene.labels ?? [], alt: imageInfo(scene.wide).alt, cardAlt: imageInfo(scene.card).alt
  };
}

export const files = images;
const widthsInFrame: Record<string, number> = {
  "robot-studio-bellabot": 0.431,
  "robot-studio-t300": 0.535,
  "robot-studio-cc1-pro": 0.770,
  "robot-studio-greetingbot-mini": 0.370,
  "robot-studio-spot": 0.930,
  "robot-studio-tfmini-s": 0.930,
  "robot-bellabot": 0.386,
  "robot-t300": 0.479,
  "robot-cc1-pro": 0.920,
  "robot-greetingbot-mini": 0.367,
  "robot-spot": 0.930,
  "robot-tfmini-s": 0.888,
  "robot-asistenta": 0.297,
  "robot-componente": 0.674,
  "robot-curatenie": 0.704,
  "robot-inspectie": 0.545,
  "robot-livrare": 0.373,
  "robot-transport": 0.92
};
export const fitOf = (name: string) => Math.min(1.5, .94 / (widthsInFrame[name] ?? .94)).toFixed(2);
export function heroOf(slug = 'toate') {
  const studio = 'lume-studio-' + slug;
  if (Object.hasOwn(images, studio)) return studio;
  return Object.hasOwn(images, 'lume-' + slug) ? 'lume-' + slug : 'lume-toate';
}
export const productDetail = (product: Product) => {
  const closeup = product.gallery.find(item => item.image.startsWith('detaliu-'));
  return closeup ? picture(closeup.image) : undefined;
};

// Coordinates belong to the illustrated cutout. Do not position marks by unrelated product slugs.
const keyOf = (product: Product) => imageInfo(product.image).cutout ? product.image.replace(/^robot-/, '') : '';
type Mark = { spec: string; x: number; y: number; dir: 'stanga' | 'dreapta' | 'sus'; len: number; /** a címke a pont bal oldalára húzódik */ spre?: boolean };
const marks: Record<string, Mark[]> = {
  'studio-bellabot': [{ spec: 'Sarcină pe tavă', x: 65, y: 48, dir: 'dreapta', len: 6 }, { spec: 'Viteză maximă', x: 34, y: 86, dir: 'stanga', len: 7 }],
  'studio-t300': [{ spec: 'Sarcină utilă maximă', x: 64, y: 52, dir: 'sus', len: 16 }],
  'studio-cc1-pro': [{ spec: 'Autonomie la spălare', x: 74, y: 67, dir: 'sus', len: 23 }],
  'studio-greetingbot-mini': [{ spec: 'Ecran', x: 61, y: 17, dir: 'dreapta', len: 11 }, { spec: 'Masă netă', x: 37, y: 86, dir: 'stanga', len: 11 }],
  'studio-spot': [{ spec: 'Sarcină utilă maximă recomandată', x: 55, y: 26, dir: 'sus', len: 8 }],
  'studio-tfmini-s': [{ spec: 'Câmp vizual', x: 40, y: 76, dir: 'sus', len: 37 }],
  bellabot: [{ spec: 'Sarcină pe tavă', x: 34, y: 42, dir: 'stanga', len: 7 }, { spec: 'Viteză maximă', x: 62, y: 84, dir: 'dreapta', len: 8 }],
  t300: [{ spec: 'Sarcină utilă maximă', x: 61, y: 63, dir: 'sus', len: 18 }],
  'cc1-pro': [{ spec: 'Autonomie la spălare', x: 70, y: 69, dir: 'sus', len: 19 }],
  'greetingbot-mini': [{ spec: 'Ecran', x: 62, y: 14, dir: 'dreapta', len: 10 }, { spec: 'Masă netă', x: 36, y: 85, dir: 'stanga', len: 12 }],
  spot: [{ spec: 'Sarcină utilă maximă recomandată', x: 52, y: 55, dir: 'sus', len: 12 }],
  'tfmini-s': [{ spec: 'Câmp vizual', x: 42, y: 76, dir: 'sus', len: 30 }],
  livrare: [{ spec: 'Semnalizare la sosire', x: 58, y: 11, dir: 'dreapta', len: 17 }, { spec: 'Sistem de transport', x: 36, y: 53, dir: 'stanga', len: 13 }],
  transport: [{ spec: 'Preluarea încărcăturii', x: 39, y: 18, dir: 'stanga', len: 17 }, { spec: 'Suprafață de încărcare', x: 87, y: 61, dir: 'sus', len: 24 }],
  curatenie: [{ spec: 'Metodă de curățare', x: 18, y: 89, dir: 'sus', len: 30, spre: true }],
  asistenta: [{ spec: 'Interfață', x: 58, y: 22, dir: 'dreapta', len: 17 }, { spec: 'Mod de ghidare', x: 40, y: 87, dir: 'stanga', len: 15 }],
  inspectie: [{ spec: 'Tip de inspecție', x: 45, y: 12, dir: 'stanga', len: 19 }],
  componente: [{ spec: 'Principiu de măsurare', x: 23, y: 28, dir: 'stanga', len: 19 }]
};
export const marksOf = (product: Product) => (marks[keyOf(product)] ?? []).flatMap(mark => {
  const spec = product.specs.find(item => item.label === mark.spec);
  return spec ? [{ ...mark, value: spec.value }] : [];
});

export function duo(text: string): [string, string] {
  const cut = [' cu ', ' pentru '].map(word => text.indexOf(word)).filter(i => i > 0).sort((a, b) => a - b)[0];
  return cut ? [text.slice(0, cut), text.slice(cut + 1)] : [text, ''];
}
