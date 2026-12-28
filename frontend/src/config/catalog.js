// Frontend-only catalogue grouping. Real categories and products always come from the API.
// A category added in the CMS is placed in a division automatically by its slug.
// planned: [key, slug pattern, picture]. The picture card shows until the CMS has a matching category with its own image.
export const DIVISIONS = [
  {
    key: 'care', tone: 'mugo',
    match: /mugo|soap|shampoo|care|cosmetic|detergent|hygiene|conditioner|body-?wash|hand-?wash|dish|sanitizer|cleaner|gel/i,
    planned: [['mugo', /mugo|soap/i, '/renders/mugo-laundry.jpg'], ['shampoo', /shampoo/i, '/renders/shampoo-packs.jpg'], ['personal', /personal|care/i, '/renders/body-care.jpg']],
  },
  { key: 'other', tone: 'faf', match: /.*/, planned: [['mugoRange', /$^/, '/renders/mugo-range.jpg']] },
];

// Bathroom ware is not produced yet, so the public site hides it. Set to true when production starts.
export const SHOW_BATHROOM = false;
const BATHROOM = /toilet|basin|bathtub|bathroom|bath-?tub|tap|faucet|pipe|fitting|sanitary|shower|sink/i;
export const divisionOf = (category) => DIVISIONS.find((d) => d.match.test((category && category.slug) || '')) || DIVISIONS[1];
export const isHidden = (c) => {
  const slug = (c && c.slug) || '';
  return !SHOW_BATHROOM && BATHROOM.test(slug) && !DIVISIONS[0].match.test(slug);
};
export const visibleCategories = (list) => (list || []).filter((c) => !isHidden(c));
export const visibleProducts = (list) => (list || []).filter((p) => !isHidden(p.category));
export const isMugoCategory = (c) => /mugo|soap/i.test((c && c.slug) || '');
export const isMugo = (p) => !!p && (isMugoCategory(p.category) || /mugo/i.test(`${p.slug} ${(p.name && p.name.en) || ''}`));
// MUGO brands the soap. Other products get no brand label until one is confirmed.
export const brandOf = (p) => (isMugo(p) ? 'MUGO' : '');
