import type { Product } from './site';
import { applications, services, categories, categoryOf, applicationPath, categoryPath, publicIdentifiers } from './site';
import { productImage, imageUrl } from './media';
import { languageFor, localizedSpecLabel } from '../i18n';
import seo from './seo.json';
import content from './content.json';
import navigation from './navigation.json';
import { editorialPages } from './pages';

export const production = process.env.SITE_MODE === 'production';
interface Seo { title?: string; description?: string; }
const pages: Record<string, Seo> = seo.pages;

export function metadata(url: URL, origin: URL, title: string, product?: Product) {
  const path = url.pathname === '/' ? '/ro/' : url.pathname;
  const canonical = new URL(path, origin).href;
  const category = categories.find(item => categoryPath(item.slug) === path);
  const domain = applications.find(item => applicationPath(item.slug) === path);
  const service = services.find(item => '/ro/servicii/' + item.slug + '/' === path);
  const legal = navigation.legal.find(item => '/ro/' + item.slug + '/' === path);
  const doc = legal && content.legal[legal.slug as keyof typeof content.legal];
  const editorial = editorialPages.find(page => page.href === path);
  const { page: translated, copy } = languageFor(path);
  const description = translated?.description || pages[path]?.description || product?.summary || category?.description ||
    domain?.summary || service?.summary || editorial?.lead || doc?.intro || legal?.scope || 'MAGNUM ROBOTICS';
  const display = (pages[path]?.title || title) + ' — MAGNUM ROBOTICS';
  const image = new URL(imageUrl(product ? productImage(product).image : domain?.scene.wide ?? (path === '/ro/roboti/' ? 'lume-toate' : category?.image ?? 'hero')), origin).href;
  const brand = 'MAGNUM ROBOTICS';
  const ids = product && publicIdentifiers(product);
  const schema = product ? {
    '@context':'https://schema.org', '@type':'Product', name:translated?.title ?? product.name,
    description:translated?.description ?? product.summary, image, url:canonical, category:copy(categoryOf(product).name),
    ...(ids?.brand && {brand:{'@type':'Brand',name:ids.brand}}),
    ...(ids?.sku && {sku:ids.sku}), ...(ids?.gtin && {gtin:ids.gtin}),
    additionalProperty:product.specs.map(row=>({'@type':'PropertyValue',name:localizedSpecLabel(row.label,copy),value:copy(row.value)}))
  } : {
    '@context':'https://schema.org', '@type':(translated?.source ?? path) === '/ro/' ? 'WebSite' : 'WebPage',
    name:(translated?.source ?? path) === '/ro/' ? brand : title, description, url:canonical, inLanguage:translated?.locale || 'ro'
  };
  return {canonical, description, image, display, json:JSON.stringify(schema).replace(/</g,'\\u003c')};
}
