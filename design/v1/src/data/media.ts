/** Képek hozzárendelése a katalógushoz. Új termék kép nélkül a kategóriája koncepcióképét kapja. */
import type { Product, Category } from '@data/site';

export const CONCEPT = 'Randare de concept';

const byCategory: Record<string, { image: string; alt: string }> = {
  livrare: { image: 'robot-livrare', alt: 'Robot cu trei tăvi suprapuse și ecran în partea de sus. Randare de concept.' },
  curatenie: { image: 'robot-curatenie', alt: 'Robot de curățare cu perii laterale și mâner. Randare de concept.' },
  asistenta: { image: 'robot-asistenta', alt: 'Robot cu ecran tactil vertical pe o bază rotundă. Randare de concept.' },
  inspectie: { image: 'robot-inspectie', alt: 'Platformă cu patru roți și cameră pe un catarg reglabil. Randare de concept.' },
  componente: { image: 'robot-componente', alt: 'Senzor optic fixat pe un suport metalic. Randare de concept.' }
};
const byProduct: Record<string, { image: string; alt: string }> = {
  'platforma-de-transport': { image: 'robot-transport', alt: 'Platformă mobilă joasă, încărcată cu trei cutii. Randare de concept.' }
};
export const categoryImage = (slug: Category['slug']) => byCategory[slug] ?? byCategory.livrare;
export const productImage = (product: Product) => byProduct[product.slug] ?? categoryImage(product.category);

/** Galéria: a „Detaliu” kép csak ott jelenik meg, ahol van hozzá anyag. */
export const productDetail: Record<string, { image: string; alt: string }> = {
  'robot-de-livrare': { image: 'detaliu', alt: 'Detaliu cu ecranul și tăvile robotului de livrare. Randare de concept.' }
};

type Scene = { card: string; wide: string; alt: string; labels: { text: string; x: number; y: number; side?: 'left' | 'right' }[] };
/** A feliratok HTML-ben ülnek a képen, így fordíthatók és felolvashatók. Helyük a render kimenetéből származik. */
export const scenes: Record<string, Scene> = {
  hoteluri: {
    card: 'card-hoteluri', wide: 'scena-hoteluri',
    alt: 'Machetă de hotel cu recepție, bucătărie și sală de evenimente, unite de un traseu. Un robot de livrare și unul de ghidare sunt pe traseu. Randare de concept.',
    labels: [{ text: 'Bucătărie', x: 12.15, y: 50.15 }, { text: 'Recepție', x: 42.97, y: 34.91 }, { text: 'Sală de evenimente', x: 73.26, y: 36.59 }]
  },
  clinici: {
    card: 'card-clinici', wide: 'scena-clinici',
    alt: 'Machetă de clinică cu recepție și cabinete, unite de un traseu. Un robot de ghidare și unul de livrare sunt pe traseu. Randare de concept.',
    labels: [{ text: 'Cabinet', x: 14.59, y: 51.02 }, { text: 'Recepție', x: 41.05, y: 37.59 }, { text: 'Cabinet', x: 68.05, y: 32.58 }]
  },
  logistica: {
    card: 'card-logistica', wide: 'scena-logistica',
    alt: 'Machetă de depozit cu rafturi. O platformă transportă cutii, iar un robot de inspecție parcurge culoarul. Randare de concept.',
    labels: [{ text: 'Recepția mărfii', x: 7.07, y: 82.37, side: 'right' }, { text: 'Rafturi', x: 84.24, y: 37.06 }, { text: 'Expediere', x: 56.57, y: 72.31 }]
  }
};
export const sceneOf = (slug: string) => scenes[slug] ?? scenes.hoteluri;
