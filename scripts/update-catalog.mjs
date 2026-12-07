
import { mkdir, writeFile } from 'node:fs/promises';

const API_URL = 'https://api.openskin.dev/v1/items';
const LIMIT = 500;

const items = new Map();

let page = 1;
let total = 0;

async function updateCatalog() {
  do {
    const response = await fetch(
      `${API_URL}?page=${page}&limit=${LIMIT}`,
      {
        signal: AbortSignal.timeout(30000)
      }
    );

    if (!response.ok) {
      throw new Error('Помилка API: ' + response.status);
    }

    const result = await response.json();

    if (!Array.isArray(result.data) ||
        !Number.isInteger(result.total)) {
      throw new Error('Некоректна відповідь API.');
    }

    if (page === 1) {
      total = result.total;
    }

    if (result.data.length === 0 && items.size < total) {
      throw new Error('Каталог завантажено не повністю.');
    }

    result.data.forEach(item => {
      if (typeof item.name !== 'string') return;

      items.set(item.name, {
        name: item.name,
        type: item.type || '',
        weapon: item.weapon || '',
        exterior: item.exterior || ''
      });
    });

    console.log(
      `Сторінка ${page}: ${items.size} / ${total}`
    );

    page++;

    await new Promise(resolve => setTimeout(resolve, 200));

  } while ((page - 1) * LIMIT < total);

  if (items.size === 0 || items.size !== total) {
    throw new Error(
      'Кількість унікальних предметів не відповідає total.'
    );
  }

  await mkdir('public/data', { recursive: true });

  await writeFile(
    'public/data/catalog.json',
    JSON.stringify(Array.from(items.values())),
    'utf8'
  );

  console.log('Каталог успішно збережено.');
  console.log('Усього предметів: ' + items.size);
}

updateCatalog().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
