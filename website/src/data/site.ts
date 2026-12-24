import data from './catalog.json' with { type: 'json' };
import navigation from './navigation.json' with { type: 'json' };
import { isGatedLabel } from './gated.ts';
import { guides } from './advice.ts';

const identityLabels = {
  brand: 'Marcă', sku: 'SKU', internalCode: 'Cod intern', gtin: 'EAN / GTIN'
};
const detailLabels = {
  installation: 'Instalare', compatibility: 'Compatibilitate', languages: 'Limbi', availability: 'Disponibilitate'
};
type Identifier = keyof typeof identityLabels;
type Detail = keyof typeof detailLabels;
type Group = { slug: string; name: string; visibility?: Partial<Record<Identifier, boolean>> };
export type Category = Group & {
  description: string;
  image: string;
  icon?: string;
  subcategories?: Group[];
};
export type Application = {
  slug: string;
  name: string;
  summary: string;
  problem: string;
  benefits: string[];
  scene: { card: string; wide: string; labels?: { text: string; x: number; y: number; side?: string }[] };
};
type Service = { slug: string; name: string; summary: string; enabled: boolean };
type SourceProduct = {
  slug: string;
  name: string;
  published: boolean;
  featured: boolean;
  category: string;
  subcategory?: string;
  type: string;
  summary: string;
  manufacturerUrl?: string;
  description?: string;
  features?: string[];
  applications?: string[];
  benefits?: string[];
  specs?: { label: string; value: string }[];
  variants?: string[];
  accessories?: string[];
  configurations?: string[];
  image: string;
  gallery?: { image: string; label: string }[];
  video?: { src: string; captions: string; transcript: string; poster?: string };
  pdf?: { src: string; reviewed: boolean };
  optional?: Partial<Record<Identifier, { visible: boolean; value: string }>> &
    Partial<Record<Detail, { confirmed: boolean; value: string }>>;
};

export const { links, legal, steps } = navigation;
export const referenceCatalog = data.demo;
export const categories: Category[] = data.categories;
export const applications: Application[] = data.applications;
export const services: Service[] = (data.services as Service[]).filter(service => service.enabled === true);

function resolveCategory(groups: Category[], slug: string) {
  const match = groups.find(item => item.slug === slug);
  if (!match) throw new Error('Categorie necunoscută: ' + slug);
  return match;
}

// Incomplete drafts stay in the source catalog and never reach page templates.
type ProductRecord = Pick<SourceProduct, 'slug' | 'name' | 'published'> & Partial<SourceProduct>;
function publishable(item: ProductRecord): item is SourceProduct {
  if (item.published !== true) return false;
  if (!item.category || !item.type || !item.summary || !item.image || typeof item.featured !== 'boolean') {
    throw new Error('Fișă de produs incompletă: ' + item.slug);
  }
  return true;
}

// Copy only public fields. A category or subcategory can veto an identifier,
// but can never publish one that the individual product has not approved.
export function publishedProducts(source: ProductRecord[], groups: Category[]) {
  return source.filter(publishable).map(item => {
    const category = resolveCategory(groups, item.category);
    const child = category.subcategories?.find(group => group.slug === item.subcategory);
    if (item.subcategory && !child) throw new Error('Subcategorie necunoscută: ' + item.slug);
    const identifiers: Partial<Record<Identifier, string>> = {};
    const confirmed: Partial<Record<Detail, string>> = {};
    for (const key of Object.keys(identityLabels) as Identifier[]) {
      const field = item.optional?.[key];
      if (field?.visible === true && field.value?.trim() &&
          category.visibility?.[key] !== false && child?.visibility?.[key] !== false) {
        identifiers[key] = field.value;
      }
    }
    for (const key of Object.keys(detailLabels) as Detail[]) {
      const field = item.optional?.[key];
      if (field?.confirmed === true && field.value?.trim()) confirmed[key] = field.value;
    }

    return {
      slug: item.slug, name: item.name, category: category.slug, subcategory: child?.slug,
      featured: item.featured === true, type: item.type, summary: item.summary, description: item.description,
      manufacturerUrl: identifiers.brand ? item.manufacturerUrl : undefined,
      features: item.features ?? [], applications: item.applications ?? [], benefits: item.benefits ?? [],
      specs: (item.specs ?? []).filter(({ label }) => !isGatedLabel(label)).map(({ label, value }) => ({ label, value })),
      variants: item.variants ?? [], accessories: item.accessories ?? [], configurations: item.configurations ?? [],
      image: item.image, gallery: item.gallery ?? [], video: item.video,
      pdf: item.pdf?.reviewed === true ? item.pdf.src : undefined, identifiers, confirmed
    };
  });
}
export const products = publishedProducts(data.products, categories);
export type Product = typeof products[number];
export const categoryOf = (product: Product) => resolveCategory(categories, product.category);
export const publicIdentifiers = (product: Product) => product.identifiers;
const unchanged = (value: string) => value;
export function extraFields(product: Product, labelText = unchanged, confirmedText = unchanged) {
  const labels = { ...identityLabels, ...detailLabels };
  const fields = { ...product.identifiers, ...product.confirmed };
  return (Object.keys(labels) as Array<keyof typeof labels>).flatMap(key => {
    const value = fields[key];
    return value ? [{ label: labelText(labels[key]), value: Object.hasOwn(detailLabels, key) ? confirmedText(value) : value }] : [];
  });
}

export function searchText(product: Product, copy = unchanged) {
  const group = categoryOf(product);
  return [
    product.name, product.summary, product.description, product.type, group.name,
    group.subcategories?.find(child => child.slug === product.subcategory)?.name,
    ...product.features,
    ...product.specs.flatMap(row => [row.label, row.value]),
    ...applications.filter(app => product.applications.includes(app.slug)).map(app => app.name)
  ].filter((value): value is string => !!value).map(copy).concat(Object.values(product.identifiers)).join(' ');
}

export function catalogIndex(product: Product, locale: string, copy = unchanged) {
  const guide = locale === 'ro' && Object.hasOwn(guides, product.slug) ? guides[product.slug] : undefined;
  const aliases: Record<string,string> = { hoteluri:'hotel', clinici:'clinică', logistica:'depozit depozite' };
  const domains = locale === 'ro' ? product.applications.map(slug => Object.hasOwn(aliases,slug) ? aliases[slug] : '') : [];
  return [searchText(product, copy), copy(product.name).replace(/[ -]/g,''), guide?.keywords, guide?.task, ...domains].filter(Boolean).join(' ');
}

export const categoryPath = (slug: string) => '/ro/roboti/categorie/' + slug + '/';
export const productPath = (slug: string) => '/ro/roboti/' + slug + '/';
export const applicationPath = (slug: string) => '/ro/aplicatii/' + slug + '/';
export const requestPath = (tip: string, product?: Product) => {
  const params = new URLSearchParams({ tip });
  if (product) params.set('produs', product.slug);
  return '/ro/contact/?' + params.toString();
};
