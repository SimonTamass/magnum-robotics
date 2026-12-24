import { strict as assert } from 'node:assert';
import { applicationPath, applications, categories, categoryPath, legal, links, productPath, products, requestPath, services } from '../data/site.ts';
import pages from './pages.json' with { type: 'json' };
import examples from './examples.json' with { type: 'json' };
import labels from './ui.json' with { type: 'json' };
import messages from './messages.json' with { type: 'json' };
import localizedCopy from './content.json' with { type: 'json' };
import exampleCopy from './example-copy.json' with { type: 'json' };
import { isGatedLabel } from '../data/gated.ts';
import catalog from '../data/catalog.json' with { type: 'json' };
import seo from '../data/seo.json' with { type: 'json' };

export const locales = ['ro', 'hu', 'en'] as const;
export type Locale = typeof locales[number];
type AdditionalLocale = Exclude<Locale, 'ro'>;
export const ogLocale = { ro: 'ro_RO', hu: 'hu_HU', en: 'en_GB' };
type UI = typeof labels.ro & { links?: Record<string, string> };
export const ui: Record<Locale, UI> = labels;

export interface Translation {
  locale: AdditionalLocale;
  source: string;
  slug: string;
  published: boolean;
  title: string;
  description: string;
  lead?: string;
  sections?: { heading: string; text: string }[];
}
type Version = { locale: Locale; href: string };
type Copy = Record<AdditionalLocale, Record<string, string>>;

const sources = new Set([
  '/ro/', '/ro/roboti/', '/ro/aplicatii/', '/ro/servicii/', '/ro/contact/',
  '/ro/despre-noi/',
  ...categories.map(item => categoryPath(item.slug)),
  ...products.map(item => productPath(item.slug)),
  ...applications.map(item => applicationPath(item.slug)),
  ...legal.map(page => '/ro/' + page.slug + '/'),
  ...services.map(service => '/ro/servicii/' + service.slug + '/')
]);
const knownSources = new Set([
  ...sources,
  ...catalog.products.map(item => productPath(item.slug)),
  ...catalog.services.map(item => '/ro/servicii/' + item.slug + '/')
]);

function text(value: unknown, key: string, maximum = 200) {
  assert(typeof value === 'string' && value.trim().length && value.length <= maximum, 'Invalid translation: ' + key);
}

for (const locale of locales) {
  for (const key of Object.keys(labels.ro) as (keyof typeof labels.ro)[]) {
    text(ui[locale][key], locale + '.' + key, 500);
  }
  if (locale !== 'ro') {
    // Optional menu entries use the Romanian label until a translation is added.
    const required = ['/ro/', '/ro/roboti/', '/ro/aplicatii/', '/ro/servicii/', '/ro/despre-noi/', '/ro/contact/'];
    const menu = links.filter(item => required.includes(item.href) || Object.hasOwn(ui[locale].links ?? {}, item.href));
    for (const href of [...menu.map(item => item.href), ...legal.map(item => '/ro/' + item.slug + '/')]) {
      text(ui[locale].links?.[href], locale + '.links.' + href);
    }
  }
}

function validate(entry: unknown): asserts entry is Translation {
  assert(entry && typeof entry === 'object', 'Translation must be an object');
  const page = entry as Translation;
  const keys = ['locale', 'source', 'slug', 'published', 'title', 'description', 'lead', 'sections'];
  assert(Object.keys(page).every(key => keys.includes(key)), 'Unexpected field in translation');
  assert(page.locale === 'hu' || page.locale === 'en', 'Unsupported translation locale');
  assert(typeof page.published === 'boolean', 'Missing translation publication flag');
  assert(knownSources.has(page.source), 'Unknown Romanian source page: ' + page.source);
  assert(typeof page.slug === 'string' && page.slug.length <= 180, 'Invalid translation slug');
  assert(page.slug === '' ? page.source === '/ro/' :
    page.slug.split('/').every(segment => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(segment) &&
      !/^(?:404|prn|aux|con|nul|com\d|lpt\d)$/.test(segment)), 'Invalid translation slug');
  text(page.title, 'title');
  text(page.description, 'description', 500);
  if (page.lead !== undefined) text(page.lead, 'lead', 3000);
  if (legal.some(item => page.source === '/ro/' + item.slug + '/')) {
    assert(page.lead && page.sections?.length, 'Legal translations require lead and sections');
  }
  if (page.sections !== undefined) assert(Array.isArray(page.sections) && page.sections.length, 'Expected translated sections');
  for (const section of page.sections ?? []) {
    text(section?.heading, 'section.heading');
    text(section?.text, 'section.text', 20000);
  }
}

function urlFor(page: Translation) {
  return '/' + page.locale + '/' + (page.slug ? page.slug + '/' : '');
}

// The Romanian source path is stable even if an individual translation changes its slug.
export function translationIndex(records: unknown) {
  assert(Array.isArray(records), 'Expected a list of translations');
  const published = new Map<string, Translation>();
  const bySource = new Map<string, Map<Locale, string>>();
  const slugs = new Set<string>();
  const languages = new Set<string>();
  for (const page of records) {
    validate(page);
    const href = urlFor(page);
    const key = page.locale + ':' + page.source;
    assert(!slugs.has(href), 'Duplicate translation URL: ' + href);
    assert(!languages.has(key), 'Duplicate language for source: ' + page.source);
    slugs.add(href);
    languages.add(key);
    if (!page.published || !sources.has(page.source)) continue;
    published.set(href, page);
    const urls = bySource.get(page.source) ?? new Map<Locale, string>([['ro', page.source]]);
    urls.set(page.locale, href);
    bySource.set(page.source, urls);
  }

  function variants(path: string): Version[] {
    const source = published.get(path)?.source ?? path;
    const versions = bySource.get(source);
    if (!versions) return [];
    return locales.flatMap(locale => {
      const href = versions.get(locale);
      return href ? [{ locale, href }] : [];
    });
  }

  return {
    routes: Array.from(published.values(), page => ({
      params: { locale: page.locale, slug: page.slug || undefined }, props: { page }
    })),
    pageAt: (path: string) => published.get(path),
    variants,
    alternates(path: string, origin: URL) {
      const versions = variants(path);
      if (!versions.length) return [];
      const links = versions.map(item => ({ hreflang: item.locale, href: new URL(item.href, origin).href }));
      return [...links, { hreflang: 'x-default', href: links[0].href }];
    },
    link(source: string, locale: Locale, original: string) {
      const path = source.split(/[?#]/, 1)[0];
      const target = bySource.get(path)?.get(locale);
      const href = target ? target + source.slice(path.length) : source;
      const label = ui[locale].links?.[path] ?? original;
      return { href, label, fallback: locale !== 'ro' && !target };
    }
  };
}

export function configuredTranslations(env: NodeJS.ProcessEnv) {
  if (env.I18N_EXAMPLES === '1') {
    assert(env.SITE_MODE === 'local', 'Example translations require explicit local mode');
    assert(pages.length === 0, 'Use examples only with an empty translation list');
    // Drop a local product demo only when its missing source was explicitly
    // redirected to the catalog. Real translations always require a source.
    const retired = new Set(Object.entries(seo.redirects)
      .filter(([from, to]) => to === '/ro/roboti/' && /^\/ro\/roboti\/[a-z0-9-]+\/$/.test(from) && !knownSources.has(from))
      .map(([from]) => from));
    return translationIndex(examples.filter(page => !retired.has(page.source)));
  }
  return translationIndex(pages);
}

export const translations = configuredTranslations(process.env);

function copyIndex(raw: Copy) {
  assert.deepEqual(Object.keys(raw).sort(), ['en', 'hu'], 'Expected both translation dictionaries');
  for (const locale of ['hu', 'en'] as const) {
    for (const [source, translated] of Object.entries(raw[locale])) {
      text(source, 'source text', 100000);
      text(translated, locale + ' content', 100000);
    }
  }
  return raw;
}

const dictionaries = copyIndex(localizedCopy);
const samples = copyIndex(exampleCopy);
const isExample = process.env.I18N_EXAMPLES === '1';
const interfaceCopy: Readonly<Record<string, readonly string[]>> = messages;

export function localizedSpecLabel(original: string, copy: (value: string) => string) {
  const label = copy(original);
  assert(!isGatedLabel(label), 'Use the dedicated visibility field for translated specification: ' + label);
  return label;
}

export function languageFor(path: string) {
  const page = translations.pageAt(path);
  const locale: Locale = page?.locale ?? 'ro';
  const translation = locale === 'ro' ? undefined : isExample ? samples[locale] : dictionaries[locale];
  const labels = ui[locale];

  function t(original: string) {
    if (locale === 'ro') return original;
    const value = Object.hasOwn(interfaceCopy, original) ? interfaceCopy[original][locale === 'hu' ? 0 : 1] : undefined;
    assert(value, 'Missing interface translation (' + locale + '): ' + original);
    return value;
  }

  function copy(original: string) {
    if (!translation || !original) return original;
    if (Object.hasOwn(translation, original)) return translation[original];
    if (isExample) return locale === 'hu' ? 'Helyi mintaadat' : 'Local sample content';
    throw new Error('Missing approved ' + locale + ' text on ' + path + ': ' + original.slice(0, 140));
  }

  return {
    page, locale, labels, t, copy,
    title: (original: string) => page?.title ?? original,
    lead: (original: string) => page?.lead ?? copy(original),
    href: (source: string) => translations.link(source, locale, '').href,
    quoteHref: (tip: string, product?: (typeof products)[number]) =>
      translations.link(requestPath(tip, product), locale, '').href
  };
}
