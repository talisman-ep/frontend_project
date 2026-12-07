
const form = document.getElementById('filter-form');
const search = document.getElementById('search');
const category = document.getElementById('category');
const maxPrice = document.getElementById('max-price');
const result = document.getElementById('filter-result');
const cards = document.querySelectorAll('.catalog-group .skin-card');
const groups = document.querySelectorAll('.catalog-group');

function filterItems() {
  const query = search.value.trim().toLowerCase();
  const limit = maxPrice.value === '' ? Infinity : Number(maxPrice.value);
  let count = 0;

  cards.forEach(function (card) {
    const name = card.querySelector('h3').textContent.toLowerCase();

    const matches = name.includes(query) &&
      (category.value === 'all' || card.dataset.category === category.value) &&
      Number(card.dataset.price) <= limit;

    card.hidden = !matches;

    if (matches) count++;
  });

  groups.forEach(function (group) {
    group.hidden = !group.querySelector('.skin-card:not([hidden])');
  });

  result.textContent = count
    ? 'Знайдено предметів: ' + count
    : 'Предметів не знайдено.';
}

form.addEventListener('submit', function (event) {
  event.preventDefault();
  filterItems();
});

search.addEventListener('input', filterItems);
category.addEventListener('change', filterItems);
maxPrice.addEventListener('input', filterItems);

form.addEventListener('reset', function () {
  setTimeout(filterItems, 0);
});

// Вибір категорії зі списку або карти зображення
document.querySelectorAll('.category-panel a, .category-panel area')
  .forEach(function (link) {
    link.addEventListener('click', function () {
      search.value = '';
      maxPrice.value = '';
      category.value = link.getAttribute('href').slice(1);
      filterItems();
    });
  });

// Пошук з головної сторінки
const params = new URLSearchParams(window.location.search);
search.value = params.get('q') || '';

filterItems();

const sortOrder = document.getElementById('sort-order');
const sortButton = document.getElementById('sort-button');

function sortItems(direction) {
  document.querySelectorAll('.catalog-grid').forEach(function (grid) {
    const items = Array.from(grid.querySelectorAll('.skin-card'));

    items.sort(function (a, b) {
      return direction * (Number(a.dataset.price) - Number(b.dataset.price));
    });

    items.forEach(function (item) {
      grid.append(item);
    });
  });
}

function sortAscending() {
  sortItems(1);
}

function sortDescending() {
  sortItems(-1);
}

sortButton.addEventListener('click', sortAscending);

sortOrder.addEventListener('change', function () {
  sortButton.removeEventListener('click', sortAscending);
  sortButton.removeEventListener('click', sortDescending);

  const handlers = {
    asc: sortAscending,
    desc: sortDescending
  };

  sortButton.addEventListener('click', handlers[sortOrder.value]);
});
