import { getBatchPrices, getLowestPrice, money } from '../src/api.js';
import { loadCatalog, findItems } from '../src/search.js';
import { api, getAccount } from '../src/clientApi.js';
import Papa from 'papaparse';

const $ = id => document.getElementById(id);
const form = $('portfolio-form');
const search = $('item-search');
const results = $('search-results');
const status = $('search-status');
const message = $('portfolio-message');
const priceStatus = $('price-status');
const dateInput = $('buy-date');
const prices = new Map();
let items = [];
let catalog = [];
let selectedName = '';
let editingId = null;
let ready = false;
let busy = false;
let searchTimer;

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function setDate() {
  dateInput.max = today();
  dateInput.defaultValue = today();
}
setDate();

function updateButtons() {
  $('add-item').disabled = busy || !ready || !selectedName;
  $('refresh-prices').disabled = busy || !ready;
  $('export-csv').disabled = busy || !ready || !items.length;
  $('import-csv').disabled = busy || !ready;
  document.querySelectorAll('.portfolio-action').forEach(button => button.disabled = busy);
}

function showPnl(element, value) {
  const n = value === null ? null : Math.round(value * 100) / 100;
  element.textContent = n === null ? '—' : (n > 0 ? '+' : n < 0 ? '-' : '') + money(Math.abs(n));
  element.classList.toggle('positive', n !== null && n > 0);
  element.classList.toggle('negative', n !== null && n < 0);
}

function actionButton(label, action) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'button secondary portfolio-action';
  button.textContent = label;
  button.addEventListener('click', action);
  return button;
}

function renderPortfolio() {
  const table = $('portfolio-body');
  table.replaceChildren();
  let cost = 0, value = 0, missing = 0;
  for (const item of items) {
    const price = prices.get(item.name) ?? null;
    const purchase = item.buyPrice * item.quantity;
    const current = price === null ? null : price * item.quantity;
    cost += purchase;
    if (current === null) missing++; else value += current;
    const row = table.insertRow();
    const name = document.createElement('th');
    name.scope = 'row';
    const link = document.createElement('a');
    link.href = 'item.html?item=' + encodeURIComponent(item.name);
    link.textContent = item.name;
    name.append(link);
    const details = document.createElement('small');
    details.className = 'item-details';
    details.textContent = [item.date, item.note].filter(Boolean).join(' · ');
    name.append(details);
    row.append(name);
    row.insertCell().textContent = item.quantity;
    row.insertCell().textContent = money(item.buyPrice);
    row.insertCell().textContent = price === null ? '—' : money(price);
    showPnl(row.insertCell(), current === null ? null : current - purchase);
    const actions = document.createElement('div');
    actions.className = 'portfolio-actions';
    actions.append(actionButton('Редагувати', () => editItem(item)), actionButton('Видалити', () => deleteItem(item)));
    row.insertCell().append(actions);
  }
  if (!items.length) {
    const cell = table.insertRow().insertCell();
    cell.colSpan = 6;
    cell.textContent = 'Портфель порожній.';
  }
  $('total-cost').textContent = money(cost);
  $('total-value').textContent = missing ? '—' : money(value);
  showPnl($('total-pnl'), missing ? null : value - cost);
  showPnl($('table-pnl'), missing ? null : value - cost);
  updateButtons();
  return missing;
}

async function loadPrices() {
  priceStatus.textContent = 'Оновлення цін...';
  prices.clear();
  renderPortfolio();
  const names = [...new Set(items.map(item => item.name))];
  let errorMessage = '';
  try {
    for (let i = 0; i < names.length; i += 100) {
      const group = names.slice(i, i + 100);
      const batch = await getBatchPrices(group);
      if (!batch.data || typeof batch.data !== 'object') throw new Error('Некоректна відповідь OpenSkin.');
      group.forEach(name => {
        const data = batch.data[name];
        prices.set(name, getLowestPrice(data?.prices || data));
      });
    }
  } catch (error) { errorMessage = error.message; }
  const missing = renderPortfolio();
  priceStatus.textContent = (missing ? `Без ціни: ${missing}. Загальна оцінка недоступна.` : names.length ? 'Ціни отримано з OpenSkin.' : 'Додайте предмети до портфеля.') + (errorMessage ? ' ' + errorMessage : '');
}

async function run(action) {
  if (busy || !ready) return;
  busy = true;
  updateButtons();
  try { await action(); }
  catch (error) { message.textContent = error.message; }
  finally { busy = false; updateButtons(); }
}

async function reload() {
  items = await api('/portfolio');
  await loadPrices();
}

function hideResults() {
  results.hidden = true;
  results.replaceChildren();
}
function choose(name, focus = true) {
  clearTimeout(searchTimer);
  selectedName = name;
  search.value = name;
  search.classList.add('selected');
  status.textContent = '✓ Предмет вибрано';
  hideResults();
  updateButtons();
  if (focus) $('quantity').focus();
}
function searchItems() {
  hideResults();
  const query = search.value.trim();
  if (query.length < 2) { status.textContent = 'Введіть щонайменше 2 символи.'; return; }
  const found = findItems(catalog, { search: query });
  for (const item of found.slice(0, 50)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'search-option';
    button.textContent = item.name;
    button.onclick = () => choose(item.name);
    results.append(button);
  }
  results.hidden = !found.length;
  status.textContent = found.length ? `Знайдено: ${found.length}. Показано: ${Math.min(found.length, 50)}.` : 'Предметів не знайдено.';
}
search.addEventListener('input', () => {
  selectedName = '';
  search.classList.remove('selected');
  clearTimeout(searchTimer);
  hideResults();
  status.textContent = 'Пошук...';
  updateButtons();
  searchTimer = setTimeout(searchItems, 200);
});
search.addEventListener('focus', () => {
  if (!selectedName && search.value.trim().length >= 2) searchItems();
});
search.addEventListener('keydown', event => {
  if (event.key === 'Escape') { clearTimeout(searchTimer); hideResults(); }
  if (event.key === 'ArrowDown' && !results.hidden) { event.preventDefault(); results.firstElementChild?.focus(); }
  if (event.key === 'Enter' && !selectedName) event.preventDefault();
});
results.addEventListener('keydown', event => {
  const current = document.activeElement;
  if (event.key === 'ArrowDown') { event.preventDefault(); current.nextElementSibling?.focus(); }
  if (event.key === 'ArrowUp') { event.preventDefault(); (current.previousElementSibling || search).focus(); }
  if (event.key === 'Escape') { event.preventDefault(); search.focus(); hideResults(); }
});

form.addEventListener('reset', () => {
  clearTimeout(searchTimer);
  selectedName = ''; editingId = null;
  hideResults(); setDate(); search.classList.remove('selected');
  $('add-title').textContent = 'Додати предмет';
  $('add-item').textContent = 'Додати';
  status.textContent = 'Введіть назву предмета.';
  updateButtons();
});
function editItem(item) {
  editingId = item.id;
  choose(item.name, false);
  $('quantity').value = item.quantity;
  $('buy-price').value = item.buyPrice;
  dateInput.value = item.date;
  $('comment').value = item.note;
  $('add-title').textContent = 'Редагувати предмет';
  $('add-item').textContent = 'Зберегти зміни';
  form.scrollIntoView({ block: 'center' });
}
function deleteItem(item) {
  if (!confirm('Видалити ' + item.name + '?')) return;
  run(async () => {
    await api('/portfolio/' + item.id, 'DELETE');
    if (editingId === item.id) form.reset();
    await reload();
    message.textContent = 'Предмет видалено.';
  });
}
dateInput.addEventListener('focus', () => dateInput.max = today());
form.addEventListener('submit', event => {
  event.preventDefault();
  dateInput.max = today();
  if (!selectedName || !form.reportValidity()) return;
  const item = { name: selectedName, quantity: Number($('quantity').value), buyPrice: Number($('buy-price').value), date: dateInput.value, note: $('comment').value.trim() };
  run(async () => {
    await api(editingId ? '/portfolio/' + editingId : '/portfolio', editingId ? 'PUT' : 'POST', item);
    form.reset();
    await reload();
    message.textContent = 'Предмет збережено.';
  });
});
$('refresh-prices').onclick = () => run(loadPrices);

$('export-csv').onclick = () => {
  const fields = ['name', 'quantity', 'buyPrice', 'date', 'note'];
  // Захист від інтерпретації приміток як формул у таблицях.
  const csv = Papa.unparse({ fields, data: items.map(item => fields.map(field => item[field])) }, { escapeFormulae: true });
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url; link.download = 'portfolio.csv'; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
$('import-csv').addEventListener('change', event => {
  const file = event.target.files[0];
  if (!file) return;
  event.target.value = '';
  run(async () => {
    if (file.size > 200000) throw new Error('CSV має бути не більше 200 КБ.');
    const parsed = Papa.parse((await file.text()).replace(/^\uFEFF/, ''), { header: true, skipEmptyLines: 'greedy' });
    const fields = ['name', 'quantity', 'buyPrice', 'date', 'note'];
    if (parsed.errors.length || !fields.every(field => parsed.meta.fields?.includes(field))) throw new Error('Некоректний CSV. Використайте формат експортованого файлу.');
    const rows = parsed.data.map(item => ({ name: item.name, quantity: Number(item.quantity), buyPrice: Number(item.buyPrice), date: item.date, note: item.note || '' }));
    const result = await api('/portfolio/import', 'POST', { items: rows });
    await reload();
    message.textContent = `Імпортовано позицій: ${result.count}.`;
  });
});

async function init() {
  try {
    const user = await getAccount();
    if (!user) {
      $('account-status').textContent = 'Для доступу до портфеля увійдіть у свій акаунт.';
      const link = document.createElement('a');
      link.href = 'profile.html#login'; link.textContent = ' Увійти →';
      $('account-status').append(link);
      return;
    }
    $('account-status').textContent = 'Портфель користувача: ' + user.username;
    $('private-portfolio').hidden = false;
    catalog = await loadCatalog();
    ready = true;
    search.disabled = false;
    status.textContent = `Доступно предметів: ${catalog.length}. Введіть назву.`;
    const requested = new URLSearchParams(location.search).get('item');
    if (requested && catalog.some(item => item.name === requested)) choose(requested, false);
    await run(reload);
  } catch (error) { $('account-status').textContent = error.message; }
}
init();