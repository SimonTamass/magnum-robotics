// Public specifications are free text. Identifier and confirmation fields, however,
// must go through the visibility rules even if a supplier uses a different label.
const reserved = [
  /\b(?:s *k *u|e *a *n|g *t *i *n)(?: *\d+)?\b/,
  /\b(?:cod(?:ul)? intern|internal (?:code|id)|belso (?:kod|azonosito)|cikkszam|vonalkod|cod de bare|bar ?code)\b/,
  /\b(?:marca|brand|marka|compatibilitate|compatibility|kompatibilitas|limbi|languages?|nyelvek|instalare|installation|telepites|disponibilitate|availability|elerhetoseg)\b/,
  /^(?:codintern|internalcode|belsokod|codsku|skucode|skukod|codean|codgtin|eangtin|gtinean|ean(?:8|13)|gtin(?:8|12|13|14))$/
];

export function isGatedLabel(label: string): boolean {
  const clean = label.normalize('NFKD').replace(/[\p{M}\p{Cf}]/gu, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  return reserved.some(pattern => pattern.test(clean));
}
