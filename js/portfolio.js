
import { getBatchPrices, getLowestPrice, money } from '../src/api.js';
import { loadCatalog, findItems } from '../src/search.js';

const form = document.getElementById('portfolio-form');
const tableBody = document.getElementById('portfolio-body');
const message = document.getElementById('portfolio-message');
const storageMessage = document.getElementById('storage-message');
const priceStatus = document.getElementById('price-status');

const searchInput = document.getElementById('item-search');
const searchResults = document.getElementById('search-results');
const searchStatus = document.getElementById('search-status');

const dateInput = document.getElementById('buy-date');
const addButton = document.getElementById('add-item');
const refreshButton = document.getElementById('refresh-prices');

const storageKey = 'cs2-portfolio';
const prices = new Map();

let items = [];
let catalog = [];
let selectedName = '';
let catalogReady = false;
let refreshing = false;
let searchTimer;

const oldNames = {
  'AK-47 | Redline': 'AK-47 | Redline (Field-Tested)',
  'AWP | Asiimov': 'AWP | Asiimov (Field-Tested)',
  'USP-S | Kill Confirmed': 'USP-S | Kill Confirmed (Minimal Wear)',
  'M4A1-S | Printstream': 'M4A1-S | Printstream (Field-Tested)'
};

function today() {
  const date = new Date();

  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${date.getFullYear()}-${month}-${day}`;
}

function setDate() {
  dateInput.max = today();
  dateInput.defaultValue = today();
}

setDate();

try {
  const saved = JSON.parse(
    localStorage.getItem(storageKey) || '[]'
  );

  if (Array.isArray(saved)) {
    items = saved.filter(item =>
      item &&
      typeof item.name === 'string' &&
      Number.isInteger(item.quantity) &&
      item.quantity > 0 &&
      Number.isFinite(item.buyPrice) &&
      item.buyPrice > 0
    );

    items = items.map(item => ({
      ...item,
      name: Object.hasOwn(oldNames, item.name)
        ? oldNames[item.name]
        : item.name
    }));
  }
} catch (error) {
  storageMessage.textContent = 'Не вдалося прочитати портфель.';
}

function saveItems() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(items));
  } catch (error) {
    storageMessage.textContent = 'Не вдалося зберегти портфель.';
  }
}

function showPnl(element, value) {
  const rounded = value === null
    ? null
    : Math.round(value * 100) / 100;

  element.classList.toggle(
    'positive', rounded !== null && rounded > 0
  );

  element.classList.toggle(
    'negative', rounded !== null && rounded < 0
  );

  element.textContent = rounded === null
    ? '—'
    : (rounded > 0 ? '+' : rounded < 0 ? '-' : '') +
      money(Math.abs(rounded));
}

function renderPortfolio() {
  tableBody.replaceChildren();

  let totalCost = 0;
  let totalValue = 0;
  let missing = 0;

  items.forEach(function (item, index) {
    const price = prices.get(item.name) ?? null;
    const cost = item.buyPrice * item.quantity;

    const value = price === null
      ? null
      : price * item.quantity;

    totalCost += cost;

    if (value === null) {
      missing++;
    } else {
      totalValue += value;
    }

    const row = tableBody.insertRow();
    const name = document.createElement('th');
    const link = document.createElement('a');

    name.scope = 'row';
    link.textContent = item.name;

    link.href = 'item.html?item=' +
      encodeURIComponent(item.name);

    name.append(link);
    row.append(name);

    if (item.date || item.note) {
      const details = document.createElement('small');

      details.className = 'item-details';

      details.textContent = [item.date, item.note]
        .filter(Boolean)
        .join(' · ');

      name.append(details);
    }

    row.insertCell().textContent = item.quantity;
    row.insertCell().textContent = money(item.buyPrice);

    row.insertCell().textContent = price === null
      ? '—'
      : money(price);

    showPnl(
      row.insertCell(),
      value === null ? null : value - cost
    );

    const button = document.createElement('button');

    button.type = 'button';
    button.className = 'button secondary remove-button';
    button.textContent = 'Видалити';

    button.addEventListener('click', function () {
      items.splice(index, 1);

      saveItems();
      renderPortfolio();

      message.textContent = 'Предмет видалено.';
    });

    row.insertCell().append(button);
  });

  if (items.length === 0) {
    const cell = tableBody.insertRow().insertCell();

    cell.colSpan = 6;
    cell.textContent = 'Портфель порожній.';
  }

  document.getElementById('total-cost').textContent =
    money(totalCost);

  document.getElementById('total-value').textContent =
    missing ? '—' : money(totalValue);

  const pnl = missing ? null : totalValue - totalCost;

  showPnl(document.getElementById('total-pnl'), pnl);
  showPnl(document.getElementById('table-pnl'), pnl);

  if (!refreshing) {
    priceStatus.textContent = missing
      ? `Для ${missing} позицій немає ціни. Загальна оцінка недоступна.`
      : items.length
        ? 'Ціни отримано з OpenSkin.'
        : 'Додайте предмети до портфеля.';
  }
}

function updateButtons() {
  addButton.disabled =
    !catalogReady || refreshing || !selectedName;

  refreshButton.disabled = refreshing;
}

async function refreshPrices() {
  if (refreshing) return;

  refreshing = true;

  updateButtons();
  prices.clear();
  renderPortfolio();

  priceStatus.textContent = 'Оновлення цін...';

  let failed = false;

  try {
    const names = [...new Set(items.map(item => item.name))];

    for (let i = 0; i < names.length; i += 100) {
      const group = names.slice(i, i + 100);
      const batch = await getBatchPrices(group);

      if (!batch.data || typeof batch.data !== 'object') {
        throw new Error('Некоректна відповідь API.');
      }

      group.forEach(name => {
        const data = batch.data[name];

        prices.set(
          name,
          getLowestPrice(data?.prices || data)
        );
      });
    }

  } catch (error) {
    failed = true;

    message.textContent =
      'Не вдалося оновити всі ціни: ' + error.message;

  } finally {
    refreshing = false;

    updateButtons();
    renderPortfolio();

    if (failed) {
      priceStatus.textContent +=
        ' Помилка запиту; спробуйте ще раз.';
    }
  }
}

// Пошук та автоматичні підказки

function hideResults() {
  searchResults.hidden = true;
  searchResults.replaceChildren();
}

function selectItem(name) {
  clearTimeout(searchTimer);

  selectedName = name;
  searchInput.value = name;
  searchInput.classList.add('selected');

  hideResults();

  searchStatus.textContent = '✓ Предмет вибрано';
  searchStatus.classList.add('search-selected');

  updateButtons();

  document.getElementById('quantity').focus();
}

function searchItems() {
  const query = searchInput.value.trim();

  hideResults();

  if (query.length < 2) {
    searchStatus.textContent =
      'Введіть щонайменше 2 символи.';

    return;
  }

  const found = findItems(catalog, {
    search: query
  });

  if (found.length === 0) {
    searchStatus.textContent = 'Предметів не знайдено.';
    return;
  }

  const visible = found.slice(0, 50);

  visible.forEach(item => {
    const button = document.createElement('button');

    button.type = 'button';
    button.className = 'search-option';
    button.textContent = item.name;

    button.addEventListener('click', function () {
      selectItem(item.name);
    });

    searchResults.append(button);
  });

  searchResults.hidden = false;

  searchStatus.textContent = found.length > 50
    ? `Знайдено: ${found.length}. Показано перші 50 результатів.`
    : `Знайдено предметів: ${found.length}.`;
}

searchInput.addEventListener('input', function () {
  selectedName = '';

  searchInput.classList.remove('selected');
  searchStatus.classList.remove('search-selected');

  updateButtons();
  hideResults();

  clearTimeout(searchTimer);

  searchStatus.textContent = 'Пошук...';

  searchTimer = setTimeout(searchItems, 200);
});

searchInput.addEventListener('focus', function () {
  if (!selectedName &&
      searchInput.value.trim().length >= 2 &&
      searchResults.hidden) {

    clearTimeout(searchTimer);
    searchItems();
  }
});

// Керування результатами з клавіатури

searchInput.addEventListener('keydown', function (event) {
  if (event.key === 'Escape') {
    clearTimeout(searchTimer);
    hideResults();
  }

  if (event.key === 'ArrowDown' && !searchResults.hidden) {
    const first = searchResults.querySelector('button');

    if (first) {
      event.preventDefault();
      first.focus();
    }
  }

  if (event.key === 'Enter' && !selectedName) {
    event.preventDefault();
  }
});

searchResults.addEventListener('keydown', function (event) {
  const current = document.activeElement;

  if (event.key === 'ArrowDown') {
    event.preventDefault();
    current.nextElementSibling?.focus();
  }

  if (event.key === 'ArrowUp') {
    event.preventDefault();

    if (current.previousElementSibling) {
      current.previousElementSibling.focus();
    } else {
      searchInput.focus();
    }
  }

  if (event.key === 'Escape') {
    event.preventDefault();
    searchInput.focus();
    hideResults();
  }
});

async function initSearch() {
  try {
    catalog = await loadCatalog();

    catalogReady = true;
    searchInput.disabled = false;

    searchStatus.textContent =
      `Доступно предметів: ${catalog.length}. Введіть назву.`;

  } catch (error) {
    searchStatus.textContent =
      'Не вдалося завантажити каталог: ' + error.message;
  }

  updateButtons();
}

form.addEventListener('reset', function () {
  clearTimeout(searchTimer);

  selectedName = '';

  hideResults();
  setDate();

  searchInput.classList.remove('selected');
  searchStatus.classList.remove('search-selected');

  if (catalogReady) {
    searchStatus.textContent = 'Введіть назву предмета.';
  }

  updateButtons();
});

dateInput.addEventListener('focus', function () {
  dateInput.max = today();
});

refreshButton.addEventListener('click', refreshPrices);

form.addEventListener('submit', function (event) {
  event.preventDefault();

  if (!catalogReady || refreshing) return;

  dateInput.max = today();

  const name = selectedName;

  const quantity = Number(
    document.getElementById('quantity').value
  );

  const buyPrice = Number(
    document.getElementById('buy-price').value
  );

  const date = dateInput.value;

  const note = document.getElementById('comment')
    .value.trim();

  if (!name || !catalog.some(item => item.name === name)) {
    message.textContent = 'Оберіть предмет із результатів пошуку.';
    return;
  }

  if (!form.checkValidity() ||
      !Number.isInteger(quantity) ||
      quantity < 1 || quantity > 10000 ||
      !Number.isFinite(buyPrice) ||
      buyPrice < 0.01 || buyPrice > 1000000) {

    message.textContent = 'Перевірте введені дані.';
    return;
  }

  items.push({
    name,
    quantity,
    buyPrice,
    date,
    note
  });

  saveItems();
  form.reset();

  message.textContent = 'Предмет додано до портфеля.';

  refreshPrices();
});

renderPortfolio();
initSearch();
refreshPrices();