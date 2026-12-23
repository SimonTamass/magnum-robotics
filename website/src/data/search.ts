// Keep units with their value so a height of 300 mm doesn't match a search for 300 kg.
export function normalizeSearch(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase()
    .replace(/(\d)\s+(?=\d{3}\b)/g, '$1')
    .replace(/(\d),(?=\d)/g, '$1.')
    .replace(/(\d)\s+(?=(?:kg|g|cm|mm|m|l|h|min|wh|hz|v|w)\b)/g, '$1');
}
export function searchTerms(value: string) {
  const words = normalizeSearch(value).split(/\s+/).map(word => word === 'roboti' ? 'robot' : word);
  const meaningful = words.filter(word => !['de','pentru','si','cu','in','la'].includes(word));
  return meaningful.length ? meaningful : words;
}
export function matchesSearch(text: string, terms: string[]) {
  return terms.every(term => {
    if (!/^\d+(?:\.\d+)?[a-z]+$/.test(term)) return text.includes(term);
    // Terms reaching the regular expression contain only numbers, a decimal point and letters.
    return new RegExp('(?:^|[^\\d.])' + term.replace('.', '\\.') + '(?![a-z])').test(text);
  });
}
