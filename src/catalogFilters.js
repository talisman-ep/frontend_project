import { findItems, normalizeSearch } from './search.js';

export const emptyFilters = { type: '', weapon: '', exterior: '', rarity: '', version: '', min: '', max: '' };
export const types = { weapon: 'Зброя', knife: 'Ножі', gloves: 'Рукавички', case: 'Кейси', sticker: 'Наліпки', agent: 'Агенти', music_kit: 'Музичні набори', patch: 'Нашивки', graffiti: 'Графіті', key: 'Ключі', other: 'Інше' };
export const rarityColors = { consumer: '#b0c3d9', 'consumer grade': '#b0c3d9', industrial: '#5e98d9', 'industrial grade': '#5e98d9', 'mil-spec': '#4b69ff', 'mil-spec grade': '#4b69ff', restricted: '#a278ff', classified: '#d32ce6', covert: '#eb4b4b', contraband: '#e4ae39', rare: '#e4ae39', extraordinary: '#e4ae39', high: '#4b69ff', remarkable: '#8847ff', exotic: '#d32ce6' };
export function rarityOf(item) { return typeof item.rarity === 'string' ? item.rarity.toLowerCase().trim().replace(/_/g, ' ') : ''; }
export function rarityLabel(value) { return value === '?' || !value ? 'Невідома' : value.replace(/\b\w/g, c => c.toUpperCase()); }
export function versionOf(item) {
  if (item.stattrak === true || (item.stattrak == null && /StatTrak/i.test(item.name))) return 'stattrak';
  if (item.souvenir === true || (item.souvenir == null && /\bSouvenir\b/i.test(item.name))) return 'souvenir';
  return 'normal';
}
export function filterItems(items, query, filters) {
  const subset = items.filter(item => (!filters.rarity || (rarityOf(item) || '?') === filters.rarity) && (!filters.version || (filters.version === 'no-stattrak' ? versionOf(item) !== 'stattrak' : versionOf(item) === filters.version)));
  const base = findItems(subset, { type: filters.type, weapon: filters.weapon, exterior: filters.exterior, search: '' });
  const compact = normalizeSearch(query).replace(/\s/g, '');
  if (!compact) return base;
  const exact = base.filter(item => (item.searchText || normalizeSearch(item.name)).replace(/\s/g, '').includes(compact));
  return exact.length ? exact : findItems(base, { search: query });
}
export function visiblePrices(items, filters, sort) {
  const min = filters.min === '' ? null : Number(filters.min);
  const max = filters.max === '' ? null : Number(filters.max);
  let result = items.filter(item => (min === null && max === null) || (Number.isFinite(item.price) && (min === null || item.price >= min) && (max === null || item.price <= max)));
  if (sort === 'price-up' || sort === 'price-down') result.sort((a,b) => {
    if (a.price == null) return b.price == null ? 0 : 1;
    if (b.price == null) return -1;
    return sort === 'price-up' ? a.price - b.price : b.price - a.price;
  });
  return result;
}
