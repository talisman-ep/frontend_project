import { getBatchPrices, getLowestPrice, money } from '../src/api.js';

const hero = 'AWP | Dragon Lore (Factory New)';
const featured = [
  'AK-47 | Redline (Field-Tested)',
  'AWP | Asiimov (Field-Tested)',
  'USP-S | Kill Confirmed (Minimal Wear)'
];
const container = document.getElementById('featured-items');
const status = document.getElementById('home-status');
const heroImage = document.getElementById('hero-image');
const heroPrice = document.getElementById('hero-price');

function itemLink(name) {
  return 'item.html?item=' + encodeURIComponent(name);
}

function showImage(box, name, url, loading = false) {
  box.replaceChildren();
  const placeholder = document.createElement('span');
  placeholder.className = 'muted';
  placeholder.textContent = loading ? 'Завантаження...' : 'Зображення недоступне';
  box.append(placeholder);
  if (!url) return;

  const img = document.createElement('img');
  img.alt = name;
  img.addEventListener('load', () => { placeholder.hidden = true; });
  img.addEventListener('error', () => { img.remove(); placeholder.hidden = false; });
  placeholder.hidden = true;
  box.append(img);
  img.src = url;
}

function priceOf(item) {
  return getLowestPrice(item?.prices || item);
}

function renderCards(data = {}, loading = false) {
  container.replaceChildren();
  featured.forEach(name => {
    const item = data[name];
    const price = priceOf(item);
    const card = document.createElement('article');
    card.className = 'premium-card';
    card.innerHTML = `
      <a class="skin-link">
        <div class="premium-card-image"></div>
        <h3></h3><p class="condition"></p>
      </a>
      <div class="premium-card-bottom">
        <p class="price"></p><a class="text-link">Детальніше →</a>
      </div>
    `;
    const parts = name.match(/^(.*?) \(([^)]+)\)$/);
    card.querySelector('h3').textContent = parts ? parts[1] : name;
    card.querySelector('.condition').textContent = parts ? parts[2] : '';
    card.querySelector('.skin-link').href = itemLink(name);
    card.querySelector('.text-link').href = itemLink(name);
    card.querySelector('.price').textContent = loading ? '—' : price === null ? 'Немає ціни' : 'Від ' + money(price);
    showImage(card.querySelector('.premium-card-image'), name, item?.icon_url, loading);
    container.append(card);
  });
}

async function loadFeatured() {
  renderCards({}, true);
  try {
    const result = await getBatchPrices([hero, ...featured]);
    if (!result.data || typeof result.data !== 'object' || Array.isArray(result.data)) {
      throw new Error('Некоректна відповідь API.');
    }
    const item = result.data[hero];
    const price = priceOf(item);
    showImage(heroImage, hero, item?.icon_url);
    heroPrice.textContent = price === null ? '—' : money(price);
    renderCards(result.data);

    const count = [hero, ...featured].filter(name => priceOf(result.data[name]) !== null).length;
    if (count > 0) {
      const live = document.getElementById('market-live');
      live.textContent = 'LIVE';
      live.classList.add('is-live');
      document.getElementById('market-live-note').textContent = 'Отримано ціни OpenSkin';
    }
    status.textContent = `Отримано ціни для ${count} із 4 предметів.`;
  } catch (error) {
    showImage(heroImage, hero);
    renderCards();
    status.textContent = 'Не вдалося отримати ціни: ' + error.message;
  }
}

document.getElementById('hero-link').href = itemLink(hero);
loadFeatured();
