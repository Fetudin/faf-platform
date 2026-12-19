// Pick the text for the current language, falling back to English
export const tr = (o, lang) => (o && (o[lang] || o.en)) || '';
export const fmtDate = (d, lang) => (d ? new Date(d).toLocaleDateString(lang === 'am' ? 'am-ET' : 'en-GB', { year: 'numeric', month: 'short', day: 'numeric' }) : '');
export const safeUrl = (u) => (/^https?:\/\//i.test(u || '') ? u : '');