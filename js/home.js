
import { getBatchPrices, getLowestPrice, money } from '../src/api.js';

const featured = [
  'AK-47 | Redline (Field-Tested)',
  'AWP | Asiimov (Field-Tested)',
  'USP-S | Kill Confirmed (Minimal Wear)'
];

const container = document.getElementById('featured-items');
const status = document.getElementById('home-status');

function renderCards(data = {}) {
  container.replaceChildren();

  featured.forEach(function (name) {
    const item = data[name];
    const price = getLowestPrice(item?.prices || item);
    const link = 'item.html?item=' + encodeURIComponent(name);

    const card = document.createElement('article');
    card.className = 'card skin-card';

    card.innerHTML = `
      <a class="skin-link">
        <div class="catalog-image">
          <span class="muted">Зображення недоступне</span>
        </div>
        <h3></h3>
      </a>
      <p class="price"></p>
      <a class="text-link">Детальніше →</a>
    `;

    card.querySelector('h3').textContent = name;
    card.querySelector('.skin-link').href = link;
    card.querySelector('.text-link').href = link;

    card.querySelector('.price').textContent = price === null
      ? 'Ціна недоступна'
      : 'Від ' + money(price);

    if (item?.icon_url) {
      const imageBox = card.querySelector('.catalog-image');
      const image = document.createElement('img');
      const placeholder = imageBox.firstElementChild;

      image.alt = name;

      image.addEventListener('load', function () {
        placeholder.hidden = true;
      });

      image.addEventListener('error', function () {
        image.remove();
        placeholder.hidden = false;
      });

      imageBox.append(image);
      placeholder.hidden = true;
      image.src = item.icon_url;
    }

    container.append(card);
  });
}

async function loadFeatured() {
  try {
    const result = await getBatchPrices(featured);

    if (!result.data || typeof result.data !== 'object') {
      throw new Error('Некоректна відповідь API.');
    }

    renderCards(result.data);

    status.textContent = 'Найнижчі доступні ціни в USD.';

  } catch (error) {
    renderCards();

    status.textContent =
      'Не вдалося отримати дані: ' + error.message;
  }
}

loadFeatured();