import content from './content.json' with {type: 'json'};

export interface EditorialPage {
  slug: string;
  title: string;
  lead: string;
  sections: {heading: string; text: string}[];
  published: boolean;
}

// Keep route generation, footer links and metadata on the same publication filter.
export function publishedPages(pages: EditorialPage[]) {
  return pages.filter(page => page.published === true)
    .map(page => ({...page, href: '/ro/' + page.slug + '/'}));
}

export const editorialPages = publishedPages(content.pages);
