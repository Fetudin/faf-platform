import api from './api';

// product names are stored as { en, am }
export const label = (j) => {
  if (!j) return '';
  if (typeof j === 'string') return j;
  return j.en || j.am || Object.values(j).find((x) => typeof x === 'string') || '';
};
export const fq = (n) => Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 3 });

// walks every page of a paginated endpoint (the API allows at most 100 per page)
export async function fetchAll(path, params = {}, maxPages = 10) {
  const out = [];
  for (let p = 1; p <= maxPages; p++) {
    const r = await api.get(path, { params: { ...params, page: p, limit: 100 } });
    out.push(...(r.data.data || []));
    const m = r.data.meta;
    if (!m || p >= m.totalPages) break;
  }
  return out;
}