
import Fuse from 'fuse.js';

let catalogPromise = null;

export function normalizeSearch(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/[-‐‑–—]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function loadCatalog() {
  if (!catalogPromise) {
    catalogPromise = fetch('/data/catalog.json')
      .then(response => {
        if (!response.ok) {
          throw new Error('Не вдалося завантажити індекс.');
        }

        return response.json();
      })
      .then(items => {
        if (!Array.isArray(items)) {
          throw new Error('Некоректний індекс предметів.');
        }

        return items.map(item => ({
          ...item,
          searchText: normalizeSearch(item.name)
        }));
      })
      .catch(error => {
        catalogPromise = null;
        throw error;
      });
  }

  return catalogPromise;
}

export function findItems(items, filters = {}) {
  const query = normalizeSearch(filters.search);

  const weapon = normalizeSearch(filters.weapon)
    .replace(/\s/g, '');

  let results = items.filter(item => {
    const itemWeapon = normalizeSearch(item.weapon)
      .replace(/\s/g, '');

    return (
      (!filters.type || item.type === filters.type) &&
      (!weapon || itemWeapon.includes(weapon)) &&
      (!filters.exterior ||
        item.exterior === filters.exterior)
    );
  });

  if (!query) {
    return results;
  }

  const words = query.split(' ');

  const exactMatches = results.filter(item =>
    words.every(word => item.searchText.includes(word))
  );

  if (exactMatches.length > 0) {
    return exactMatches;
  }

  const shortWords = words.filter(word => word.length <= 3);
  const longWords = words.filter(word => word.length > 3);

  results = results.filter(item =>
    shortWords.every(word => item.searchText.includes(word))
  );

  if (longWords.length === 0) {
    return [];
  }

  const fuse = new Fuse(results, {
    keys: ['searchText'],
    threshold: 0.3,
    ignoreLocation: true
  });

  const pattern = longWords.length === 1
    ? longWords[0]
    : {
        $and: longWords.map(word => ({
          searchText: word
        }))
      };

  return fuse.search(pattern).map(result => result.item);
}