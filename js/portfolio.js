
const prices = {
  'AK-47 | Redline': 20.39,
  'AWP | Asiimov': 105,
  'USP-S | Kill Confirmed': 58,
  'M4A1-S | Printstream': 120
};

const form = document.getElementById('portfolio-form');
const tableBody = document.getElementById('portfolio-body');
const message = document.getElementById('portfolio-message');
const storageMessage = document.getElementById('storage-message');
const dateInput = document.getElementById('buy-date');

const storageKey = 'cs2-portfolio';

function getCurrentDate() {
  const today = new Date();

  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

dateInput.max = getCurrentDate();
dateInput.defaultValue = getCurrentDate();

let items = [
  {
    name: 'AK-47 | Redline',
    quantity: 2,
    buyPrice: 17,
    date: '',
    note: ''
  },
  {
    name: 'AWP | Asiimov',
    quantity: 1,
    buyPrice: 95,
    date: '',
    note: ''
  }
];

try {
  const saved = localStorage.getItem(storageKey);

  if (saved !== null) {
    const data = JSON.parse(saved);

    if (Array.isArray(data)) {
      items = data;
    }
  }
} catch (error) {
  storageMessage.textContent = 'Не вдалося прочитати збережений портфель.';
}

function saveItems() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(items));
  } catch (error) {
    storageMessage.textContent = 'Не вдалося зберегти дані в браузері.';
  }
}

function money(value) {
  return '$' + value.toFixed(2);
}

function showPnl(element, value) {
  const rounded = Math.round(value * 100) / 100;

  element.textContent =
    (rounded > 0 ? '+' : rounded < 0 ? '-' : '') +
    money(Math.abs(rounded));

  element.classList.toggle('positive', rounded > 0);
  element.classList.toggle('negative', rounded < 0);
}

function renderPortfolio() {
  tableBody.replaceChildren();

  let totalCost = 0;
  let totalValue = 0;

  items.forEach(function (item, index) {
    const price = prices[item.name];
    const cost = item.buyPrice * item.quantity;
    const value = price * item.quantity;

    totalCost += cost;
    totalValue += value;

    const row = tableBody.insertRow();
    const name = document.createElement('th');

    name.scope = 'row';
    name.textContent = item.name;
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
    row.insertCell().textContent = money(price);

    showPnl(row.insertCell(), value - cost);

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

  document.getElementById('total-cost').textContent = money(totalCost);
  document.getElementById('total-value').textContent = money(totalValue);

  showPnl(
    document.getElementById('total-pnl'),
    totalValue - totalCost
  );

  showPnl(
    document.getElementById('table-pnl'),
    totalValue - totalCost
  );
}

dateInput.addEventListener('focus', function () {
  dateInput.max = getCurrentDate();
});

form.addEventListener('submit', function (event) {
  event.preventDefault();

  const name = document.getElementById('item-name').value;
  const quantity = Number(document.getElementById('quantity').value);
  const buyPrice = Number(document.getElementById('buy-price').value);
  const date = dateInput.value;
  const note = document.getElementById('comment').value.trim();

  dateInput.max = getCurrentDate();

  if (!Object.hasOwn(prices, name)) {
    message.textContent = 'Оберіть предмет.';
    return;
  }

  if (!Number.isInteger(quantity) ||
      quantity < 1 || quantity > 10000) {
    message.textContent = 'Вкажіть коректну кількість предметів.';
    return;
  }

  if (!Number.isFinite(buyPrice) ||
      buyPrice < 0.01 || buyPrice > 1000000) {
    message.textContent = 'Вкажіть коректну ціну купівлі.';
    return;
  }

  if (!date || !dateInput.checkValidity()) {
    message.textContent = 'Вкажіть коректну дату купівлі.';
    return;
  }

  items.push({
    name: name,
    quantity: quantity,
    buyPrice: buyPrice,
    date: date,
    note: note
  });

  saveItems();
  renderPortfolio();

  dateInput.defaultValue = getCurrentDate();
  form.reset();

  message.textContent = 'Предмет додано до портфеля.';
});

renderPortfolio();