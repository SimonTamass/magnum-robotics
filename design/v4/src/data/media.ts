/** Képek hozzárendelése a katalógushoz. Új termék saját kép nélkül a kategóriája koncepcióképét kapja. */
import type { Product, Category } from '@data/site';
import media from './media.json';

export const CONCEPT = 'Randare de concept';
export type Media = { w: number; h: number; widths: number[]; temp: boolean; part?: number };
export const files = media as Record<string, Media>;
type Image = { image: string; alt: string };

const byProduct: Record<string, string> = { 'platforma-de-transport': 'transport' };
const alts: Record<string, string> = {
  livrare: 'Robot de livrare alb, cu rafturi deschise și un ecran negru în partea de sus. Randare de concept.',
  transport: 'Platformă mobilă joasă, încărcată cu trei cutii. Randare de concept.',
  curatenie: 'Robot de curățare alb, cu două perii galbene în față și mâner în spate. Randare de concept.',
  asistenta: 'Robot cu ecran tactil vertical pe o coloană subțire și bază rotundă. Randare de concept.',
  inspectie: 'Platformă cu patru roți și cameră pe un catarg vertical. Randare de concept.',
  componente: 'Senzor optic compact, fixat pe un suport metalic. Randare de concept.'
};
const image = (key: string): Image => files['robot-' + key] ? { image: 'robot-' + key, alt: alts[key] ?? CONCEPT + '.' } : { image: 'robot-livrare', alt: alts.livrare };
const keyOf = (product: Product) => byProduct[product.slug] ?? product.category;
/** Karcsú robot nagyobb, széles robot kisebb képet kap, így a panelekben egyforma súlyúak. */
export const fitOf = (name: string) => Math.min(1.5, .94 / (files[name]?.part ?? .94)).toFixed(2);
export const categoryImage = (slug: Category['slug']) => image(slug);
export const productImage = (product: Product) => image(keyOf(product));

/** A „Detaliu” kép csak ott jelenik meg a galériában, ahol már van hozzá fájl. */
export const productDetail = (product: Product): Image | undefined =>
  files['detaliu-' + keyOf(product)] && { image: 'detaliu-' + keyOf(product), alt: 'Detaliu · ' + product.name + '. Randare de concept.' };

export const heroOf = (slug?: string) => files['lume-' + slug] ? 'lume-' + slug : 'lume-toate';

type Scene = { card: string; wide: string; alt: string };
const scenes: Record<string, Scene> = {
  hoteluri: { card: 'card-hoteluri', wide: 'scena-hoteluri', alt: 'Recepția unui hotel, cu un robot de livrare și unul de ghidare în fața recepției. Randare de concept.' },
  clinici: { card: 'card-clinici', wide: 'scena-clinici', alt: 'Holul unei clinici, cu un robot de ghidare și unul de livrare. Randare de concept.' },
  logistica: { card: 'card-logistica', wide: 'scena-logistica', alt: 'Culoar de depozit cu rafturi, o platformă cu cutii și un robot de inspecție. Randare de concept.' }
};
export const sceneOf = (slug: string) => scenes[slug] ?? scenes.hoteluri;

/** Jelölések a termékoldal robotján. A szöveg a katalógus „specs” mezőjéből jön (label alapján), itt csak a pont helye van:
    x, y: a négyzetes termékkép %-a · dir: merre fut a vonal · len: a vonal hossza a kép %-ában. */
type Mark = { spec: string; x: number; y: number; dir: 'stanga' | 'dreapta' | 'sus'; len: number; /** a címke a pont bal oldalára húzódik */ spre?: boolean };
const marks: Record<string, Mark[]> = {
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
