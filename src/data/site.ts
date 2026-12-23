import data from './catalog.json';

export const { categories, applications } = data;
export const products = data.products.filter(product => product.published);
export const services = data.services.filter(service => service.enabled);
export type Product = typeof data.products[number];
export type Category = typeof data.categories[number];
export const modelFor = (item: Product) => item.slug === 'platforma-de-transport' ? 'transport' : item.category;
export const modelForScene = (slug: string) => slug === 'clinici' ? 'asistenta' : slug === 'logistica' ? 'transport' : 'livrare';
export function extraFields(product: Product) {
  const extra = product.optional;
  if (!extra) return [];
  const labels = {
    brand: 'Marcă', sku: 'SKU', internalCode: 'Cod intern', gtin: 'EAN / GTIN',
    installation: 'Instalare', compatibility: 'Compatibilitate', languages: 'Limbi', availability: 'Disponibilitate'
  };
  return (Object.keys(labels) as Array<keyof typeof labels>).flatMap(key => {
    const field = extra[key];
    if (!field?.value || !('visible' in field ? field.visible : field.confirmed)) return [];
    return [{ label: labels[key], value: field.value }];
  });
}

export function categoryOf(product: Product) {
  const match = categories.find(item => item.slug === product.category);
  if (!match) throw new Error('Categorie necunoscută pentru ' + product.slug);
  return match;
}

export const links = [
  { href: '/ro/', label: 'Acasă' },
  { href: '/ro/roboti/', label: 'Roboți' },
  { href: '/ro/aplicatii/', label: 'Aplicații' },
  { href: '/ro/servicii/', label: 'Soluții & servicii' },
  { href: '/ro/despre-noi/', label: 'Despre noi' },
  { href: '/ro/contact/', label: 'Contact' }
];

export const legal = [
  { slug: 'confidentialitate', name: 'Confidențialitate', scope: 'Operatorul, scopurile prelucrării, destinatarii, termenele de păstrare și exercitarea drepturilor.' },
  { slug: 'cookie', name: 'Cookie-uri', scope: 'Serviciile folosite, categoriile, durata și modificarea preferințelor de consimțământ.' },
  { slug: 'date-legale', name: 'Date legale', scope: 'Denumirea legală, sediul, datele de înregistrare și contactele oficiale ale societății.' }
];

export const steps = [
  { name: 'Analizăm activitatea', text: 'Descrie-ne spațiul, traseele și sarcinile pe care vrei să le automatizezi.' },
  { name: 'Alegem și testăm', text: 'Identificăm configurația potrivită și stabilim ce verificăm la demonstrație.' },
  { name: 'Pregătim instalarea', text: 'Planificăm integrarea, instruirea echipei și asistența tehnică.' }
];

export const categoryPath = (slug: string) => '/ro/roboti/categorie/' + slug + '/';
export const productPath = (slug: string) => '/ro/roboti/' + slug + '/';
export const applicationPath = (slug: string) => '/ro/aplicatii/' + slug + '/';
export const requestPath = (tip: string, product?: Product) => {
  const params = new URLSearchParams({ tip });
  if (product) params.set('produs', product.slug);
  return '/ro/contact/?' + params.toString();
};
