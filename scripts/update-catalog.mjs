import { mkdir, writeFile, rename } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';

const folder = new URL('../public/data/', import.meta.url);
const target = new URL('catalog.json', folder);
const temporary = new URL('catalog.json.tmp', folder);
const items = new Map();
const limit = 500;
let total;

function flag(value, fallback) {
  if (value === true || value === 'true' || value === 1) return true;
  if (value === false || value === 'false' || value === 0) return false;
  return fallback;
}

async function getPage(page) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const response = await fetch(`https://api.openskin.dev/v1/items?page=${page}&limit=${limit}`, {
      signal: AbortSignal.timeout(30000)
    });
    if (response.ok) return response.json();
    if (response.status !== 429 && response.status < 500) throw new Error(`HTTP ${response.status}`);
    const delay = Number(response.headers.get('retry-after')) || 2 ** attempt;
    await sleep(Math.min(60, Math.max(1, delay)) * 1000);
  }
  throw new Error(`Не вдалося отримати сторінку ${page}.`);
}

for (let page = 1; ; page++) {
  const result = await getPage(page);
  if (!Array.isArray(result.data) || !Number.isInteger(result.total) || result.total <= 0) {
    throw new Error('Некоректна структура відповіді API.');
  }
  if (total === undefined) total = result.total;
  if (total !== result.total) throw new Error('Каталог змінився під час завантаження. Повторіть запуск.');
  if (!result.data.length) throw new Error('Неочікувана порожня сторінка.');
  for (const item of result.data) {
    const name = item.name || item.market_hash_name;
    if (typeof name !== 'string' || !name.trim()) {
      throw new Error(`Missing item name on page ${page}: ${JSON.stringify(item)}`);
    }

    const type = typeof item.type === 'string' && item.type.trim()
      ? item.type.trim()
      : 'other';

    if (type === 'other' && item.type !== 'other') {
      console.warn(`Unknown type: ${name}`);
    }
    items.set(name, {
      name, type, weapon: item.weapon || '', exterior: item.exterior || '',
      rarity: typeof item.rarity === 'string' ? item.rarity.trim().toLowerCase() : '',
      stattrak: flag(item.stattrak, /StatTrak/i.test(name)),
      souvenir: flag(item.souvenir, /\bSouvenir\b/i.test(name))
    });
  }
  console.log(`Сторінка ${page}: ${items.size}/${total}`);
  if (page >= Math.ceil(total / limit)) break;
  await sleep(250);
}
if (items.size !== total) throw new Error(`Очікувалося ${total}, отримано ${items.size}. Старий індекс не змінено.`);
const rows = [...items.values()];
const known = rows.filter(item => item.rarity).length;
if (!known) throw new Error('API не повернув жодної рідкості. Старий індекс не змінено.');
await mkdir(folder, { recursive: true });
await writeFile(temporary, JSON.stringify(rows), 'utf8');
await rename(temporary, target);
console.log(`Збережено ${rows.length} предметів, рідкість відома для ${known}.`);
console.log(fileURLToPath(target));
