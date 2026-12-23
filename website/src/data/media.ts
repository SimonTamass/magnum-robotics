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

export const imageLabel = (id: string) => imageInfo(id).manufacturerImage ? 'Imagine de la producător' : CONCEPT;

// Unele imagini transparente de la producător au format portret.
// Le încadrăm cu object-fit: contain, fără a deforma fotografia.
export const isolated = (id: string) => imageInfo(id).cutout ||
  id === 'orionstar-cleanibot-m1-fata' || id === 'orionstar-greetingbot-ad-complet';
export const productDetail = (product: Product) => {
  const closeup = product.gallery.find(item => {
    const photo = imageInfo(item.image);
    return photo.w > photo.h;
  });
  return closeup ? picture(closeup.image) : undefined;
};

type Mark = { spec: string; x: number; y: number; dir: 'stanga' | 'dreapta' | 'sus'; len: number; spre?: boolean };
const marks: Record<string, Mark[]> = {
  'orionstar-luckibot-fata': [{ spec: 'Sarcină pe tavă', x: 60, y: 40, dir: 'dreapta', len: 8 }],
  'orionstar-cleanibot-m1-fata': [{ spec: 'Autonomie la spălare', x: 67, y: 48, dir: 'sus', len: 16 }],
  'orionstar-greetingbot-ad-complet': [{ spec: 'Ecran publicitar', x: 55, y: 44, dir: 'dreapta', len: 9 }],
  'orionstar-carrybot-ad150-fata': [{ spec: 'Sarcină utilă maximă', x: 65, y: 34, dir: 'sus', len: 10 }]
};
export const marksOf = (product: Product) => (marks[product.image] ?? []).flatMap(mark => {
  const spec = product.specs.find(item => item.label === mark.spec);
  return spec ? [{ ...mark, value: spec.value }] : [];
});

export function duo(text: string): [string, string] {
  const cut = [' cu ', ' pentru '].map(word => text.indexOf(word)).filter(i => i > 0).sort((a, b) => a - b)[0];
  return cut ? [text.slice(0, cut), text.slice(cut + 1)] : [text, ''];
}
