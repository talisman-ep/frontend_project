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
const images = new Map();
const drawer = $('position-drawer');
const meta = new Map();
let view = 'table';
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
  $('import-button').disabled = busy || !ready;
  $('open-position').disabled = busy || !ready;
  $('close-position').disabled = busy;
  $('cancel-position').disabled = busy;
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

// Показники та діаграми розраховуються з усіх позицій, незалежно від пошуку.
const typeLabels = { weapon: 'Зброя', knife: 'Ножі', gloves: 'Рукавички', case: 'Кейси', sticker: 'Наліпки', agent: 'Агенти', music_kit: 'Музичні набори', patch: 'Нашивки', graffiti: 'Графіті', key: 'Ключі', other: 'Інше' };
const chartColors = ['#ffab40', '#5e98d9', '#a78bfa', '#65d997', '#e87943', '#d32ce6', '#94a3b8', '#38bdf8', '#f472b6', '#e4ae39', '#8298ad'];

function element(tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value !== undefined) node.textContent = value;
  return node;
}
function showRoi(node, value) {
  node.textContent = value === null ? '—' : (value > 0 ? '+' : '') + value.toFixed(2) + '%';
  node.classList.toggle('positive', value !== null && value > 0);
  node.classList.toggle('negative', value !== null && value < 0);
}
function positionStats(item) {
  const price = prices.get(item.name) ?? null;
  const cost = item.buyPrice * item.quantity;
  const value = price === null ? null : price * item.quantity;
  const pnl = value === null ? null : value - cost;
  return { item, price, cost, value, pnl, roi: pnl === null || !cost ? null : pnl / cost * 100 };
}
function renderAnalytics(rows) {
  const cost = rows.reduce((sum, r) => sum + r.cost, 0);
  const value = rows.reduce((sum, r) => sum + (r.value ?? 0), 0);
  const missing = rows.filter(r => r.value === null).length;
  const units = rows.reduce((sum, r) => sum + r.item.quantity, 0);
  $('total-cost').textContent = money(cost);
  $('total-value').textContent = missing ? '—' : money(value);
  showPnl($('total-pnl'), missing ? null : value - cost);
  showPnl($('table-pnl'), missing ? null : value - cost);
  showRoi($('total-roi'), missing || !cost ? null : (value - cost) / cost * 100);
  $('total-units').textContent = units;
  const groups = new Map();
  for (const r of rows) {
    if (r.value === null) continue;
    const type = typeLabels[meta.get(r.item.name)?.type] || 'Інше';
    groups.set(type, (groups.get(type) || 0) + r.value);
  }
  const legend = $('allocation-legend');
  legend.replaceChildren();
  let offset = 0;
  const segments = [];
  if (value > 0) {
    [...groups].sort((a,b) => b[1] - a[1]).forEach(([type, amount], i) => {
      const color = chartColors[i % chartColors.length];
      const percent = amount / value * 100;
      segments.push(`${color} ${offset}% ${Math.min(100, offset + percent)}%`);
      offset += percent;
      const li = element('li');
      const dot = element('span', 'legend-dot');
      dot.style.background = color;
      li.append(dot, element('span', 'legend-label', type), element('strong', '', percent.toFixed(1) + '%'));
      li.title = money(amount);
      legend.append(li);
    });
  } else legend.append(element('li', 'note', rows.length ? 'Ціни недоступні.' : 'Додайте першу позицію.'));
  $('allocation-chart').style.background = segments.length ? `conic-gradient(${segments.join(', ')})` : '#303746';
  $('allocation-status').textContent = missing ? `За відомими цінами · ${rows.length - missing}/${rows.length} позицій` : 'Розподіл за ринковою вартістю';
  const returns = $('return-chart');
  returns.replaceChildren();
  const ranked = rows.filter(r => r.roi !== null).sort((a,b) => Math.abs(b.roi) - Math.abs(a.roi)).slice(0,5);
  const max = Math.max(1, ...ranked.map(r => Math.abs(r.roi)));
  for (const r of ranked) {
    const line = element('div', 'return-row');
    const heading = element('div', 'return-heading');
    const label = element('span', '', r.item.name);
    label.title = r.item.name;
    const roi = element('strong'); showRoi(roi, r.roi);
    heading.append(label, roi);
    const track = element('div', 'return-track');
    const bar = element('span', r.roi < 0 ? 'return-loss' : 'return-gain');
    bar.style.width = Math.abs(r.roi) / max * 100 + '%';
    track.append(bar); line.append(heading, track); returns.append(line);
  }
  if (!ranked.length) returns.append(element('p', 'note', 'Недостатньо даних для діаграми.'));
  return missing;
}
function itemImage(item) {
  const box = element('div', 'position-image');
  const url = images.get(item.name);
  if (url) {
    const img = element('img');
    img.alt = ''; img.loading = 'lazy'; img.src = url;
    img.onerror = () => { img.remove(); box.textContent = '—'; };
    box.append(img);
  } else box.textContent = '—';
  return box;
}
function itemLink(item) {
  const link = element('a', 'position-name', item.name);
  link.href = 'item.html?item=' + encodeURIComponent(item.name);
  return link;
}
function positionActions(item) {
  const actions = element('div', 'portfolio-actions');
  actions.append(actionButton('Редагувати', () => editItem(item)), actionButton('Видалити', () => deleteItem(item)));
  return actions;
}
function renderPositions(rows = items.map(positionStats)) {
  const table = $('portfolio-body');
  const cards = $('cards-view');
  table.replaceChildren(); cards.replaceChildren();
  const query = $('position-search').value.trim().toLowerCase();
  const visible = rows.filter(r => r.item.name.toLowerCase().includes(query));
  $('position-count').textContent = `Показано ${visible.length} із ${items.length} позицій`;
  $('table-view').hidden = view !== 'table';
  cards.hidden = view !== 'cards';
  $('view-table').setAttribute('aria-pressed', String(view === 'table'));
  $('view-cards').setAttribute('aria-pressed', String(view === 'cards'));
  for (const r of visible) {
    const item = r.item;
    const details = element('small', 'item-details', [item.date, item.note].filter(Boolean).join(' · '));
    if (view === 'table') {
      const row = table.insertRow();
      const name = element('th'); name.scope = 'row';
      const wrap = element('div', 'position-identity');
      const text = element('div'); text.append(itemLink(item), details);
      wrap.append(itemImage(item), text); name.append(wrap); row.append(name);
      row.insertCell().textContent = item.quantity;
      row.insertCell().textContent = money(item.buyPrice);
      row.insertCell().textContent = r.price === null ? '—' : money(r.price);
      showPnl(row.insertCell(), r.pnl); showRoi(row.insertCell(), r.roi);
      row.insertCell().append(positionActions(item));
    } else {
      const card = element('article', 'position-card');
      card.append(itemImage(item), itemLink(item), details);
      const list = element('dl', 'position-data');
      for (const [label, value] of [['Кількість', item.quantity], ['Купівля / шт.', money(item.buyPrice)], ['Ринок / шт.', r.price === null ? '—' : money(r.price)], ['Вартість', r.value === null ? '—' : money(r.value)]]) {
        list.append(element('dt', '', label), element('dd', '', value));
      }
      const pnl = element('strong'); showPnl(pnl, r.pnl);
      const roi = element('strong'); showRoi(roi, r.roi);
      const strip = element('div', 'card-pnl'); strip.append(pnl, roi);
      card.append(list, strip, positionActions(item)); cards.append(card);
    }
  }
  if (!visible.length) {
    const text = items.length ? 'Нічого не знайдено.' : 'Портфель порожній. Додайте свій перший предмет.';
    if (view === 'table') { const cell = table.insertRow().insertCell(); cell.colSpan = 7; cell.textContent = text; }
    else cards.append(element('p', 'note', text));
  }
  updateButtons();
}
function renderPortfolio() {
  const rows = items.map(positionStats);
  const missing = renderAnalytics(rows);
  renderPositions(rows);
  return missing;
}
$('position-search').addEventListener('input', () => renderPositions());
$('view-table').onclick = () => { view = 'table'; renderPositions(); };
$('view-cards').onclick = () => { view = 'cards'; renderPositions(); };
$('import-button').onclick = () => $('import-csv').click();

function openDrawer() {
  $('drawer-message').textContent = '';
  if (!drawer.open) drawer.showModal();
}
function closeDrawer() {
  if (busy) return;
  drawer.close(); form.reset();
}
$('open-position').onclick = () => { form.reset(); openDrawer(); search.focus(); };
$('close-position').onclick = closeDrawer;
$('cancel-position').onclick = closeDrawer;
drawer.addEventListener('cancel', event => { event.preventDefault(); closeDrawer(); });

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
        if (typeof data?.icon_url === 'string' && /^https?:\/\//i.test(data.icon_url)) images.set(name, data.icon_url);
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
  catch (error) { message.textContent = error.message; if (drawer.open) $('drawer-message').textContent = error.message; }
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
  openDrawer();
  $('quantity').focus();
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
    drawer.close();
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
    catalog.forEach(item => meta.set(item.name, item));
    ready = true;
    $('open-position').hidden = false;
    search.disabled = false;
    status.textContent = `Доступно предметів: ${catalog.length}. Введіть назву.`;
    const requested = new URLSearchParams(location.search).get('item');
    await run(reload);
    if (requested && meta.has(requested)) { choose(requested, false); openDrawer(); $('quantity').focus(); }
  } catch (error) { $('account-status').textContent = error.message; }
}
init();
