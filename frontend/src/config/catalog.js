// Frontend-only catalogue grouping. Real categories and products always come from the API.
// A category added in the CMS is placed in a division automatically by its slug.
export const DIVISIONS = [
  {
    key: 'sanitary', tone: 'faf',
    match: /toilet|basin|bath|tap|faucet|pipe|fitting|sanitary|shower|sink/i,
    // PLACEHOLDERS: shown as "coming soon" until a matching category exists in the CMS
    planned: [['toilets', /toilet/i], ['basins', /basin/i], ['bathtubs', /bathtub/i], ['bathroom', /bathroom|fitting/i], ['taps', /tap|faucet/i], ['pipes', /pipe/i]],
  },
  {
    key: 'care', tone: 'mugo',
    match: /mugo|soap|shampoo|care|cosmetic|detergent|hygiene/i,
    planned: [['mugo', /mugo|soap/i], ['shampoo', /shampoo/i], ['personal', /personal|care/i]],
  },
  { key: 'other', tone: 'faf', match: /.*/, planned: [['more', /$^/]] },
];

export const divisionOf = (category) => DIVISIONS.find((d) => d.match.test((category && category.slug) || '')) || DIVISIONS[2];
export const isMugoCategory = (c) => /mugo|soap/i.test((c && c.slug) || '');
export const isMugo = (p) => !!p && (isMugoCategory(p.category) || /mugo/i.test(`${p.slug} ${(p.name && p.name.en) || ''}`));
// FAF brands the sanitary range, MUGO brands soap. Other products get no brand until one is confirmed.
export const brandOf = (p) => (isMugo(p) ? 'MUGO' : divisionOf(p && p.category).key === 'sanitary' ? 'FAF' : '');
