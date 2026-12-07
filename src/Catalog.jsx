
import React, { useState, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';

import {
  getBatchPrices,
  getLowestPrice,
  money
} from './api.js';

import { loadCatalog, findItems } from './search.js';

import categoryImage from '../images/categories.svg';

const PAGE_SIZE = 24;

const categories = {
  '': 'Усі предмети',
  weapon: 'Зброя',
  knife: 'Ножі',
  gloves: 'Рукавички',
  case: 'Кейси',
  sticker: 'Наліпки',
  agent: 'Агенти',
  music_kit: 'Музичні набори',
  patch: 'Нашивки',
  graffiti: 'Графіті',
  key: 'Ключі',
  other: 'Інше'
};

const exteriors = [
  'Factory New',
  'Minimal Wear',
  'Field-Tested',
  'Well-Worn',
  'Battle-Scarred'
];

const defaultFilters = {
  search: '',
  type: '',
  weapon: '',
  exterior: ''
};

function SkinCard({ item }) {
  const [imageFailed, setImageFailed] = useState(false);

  const link = 'item.html?item=' +
    encodeURIComponent(item.name);

  return (
    <article className="card real-skin-card">
      <a className="skin-link" href={link}>
        <div className="catalog-image">
          {item.image && !imageFailed ? (
            <img
              src={item.image}
              alt={item.name}
              loading="lazy"
              onError={() => setImageFailed(true)}
            />
          ) : (
            <span className="muted">
              Зображення недоступне
            </span>
          )}
        </div>

        <h3>{item.name}</h3>
      </a>

      <p className="condition">{item.exterior}</p>

      <p className="price">
        {item.price !== null
          ? 'Від ' + money(item.price)
          : 'Ціна недоступна'}
      </p>

      <a className="text-link" href={link}>
        Детальніше →
      </a>
    </article>
  );
}

function CategoryMap({ onSelect }) {
  function select(event, weapon) {
    event.preventDefault();
    onSelect(weapon);
  }

  return (
    <section className="panel category-panel">
      <h2>Категорії</h2>

      <figure className="category-map">
        <img
          src={categoryImage}
          width="288"
          height="108"
          useMap="#category-map"
          alt="Категорії зброї"
        />

        <map name="category-map">
          <area
            shape="rect"
            coords="0,0,95,107"
            href="#catalog-filters"
            alt="AK-47"
            onClick={event => select(event, 'AK-47')}
          />

          <area
            shape="rect"
            coords="96,0,191,107"
            href="#catalog-filters"
            alt="AWP"
            onClick={event => select(event, 'AWP')}
          />

          <area
            shape="rect"
            coords="192,0,287,107"
            href="#catalog-filters"
            alt="USP-S"
            onClick={event => select(event, 'USP-S')}
          />
        </map>

        <figcaption>
          Швидкий пошук популярних видів зброї.
        </figcaption>
      </figure>

      <ul className="category-list">
        {['AK-47', 'AWP', 'USP-S'].map(weapon => (
          <li key={weapon}>
            <a
              href="#catalog-filters"
              onClick={event => select(event, weapon)}
            >
              {weapon}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

function CatalogFilters({
  filters,
  setFilters,
  loading,
  onSearch,
  onReset
}) {
  function changeFilter(event) {
    const { name, value } = event.target;

    setFilters(previous => ({
      ...previous,
      [name]: value
    }));
  }

  function handleSubmit(event) {
    event.preventDefault();
    onSearch();
  }

  return (
    <section className="panel" id="catalog-filters">
      <h2>Пошук і фільтрація</h2>

      <form onSubmit={handleSubmit}>
        <fieldset
          disabled={loading}
          className="market-fieldset"
        >
          <div className="real-filters">
            <div className="field">
              <label htmlFor="search">Назва предмета</label>

              <input
                id="search"
                name="search"
                type="search"
                value={filters.search}
                onChange={changeFilter}
                placeholder="Наприклад, ak redline"
              />
            </div>

            <div className="field">
              <label htmlFor="type">Тип предмета</label>

              <select
                id="type"
                name="type"
                value={filters.type}
                onChange={changeFilter}
              >
                {Object.entries(categories).map(
                  ([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  )
                )}
              </select>
            </div>

            <div className="field">
              <label htmlFor="weapon">Назва зброї</label>

              <input
                id="weapon"
                name="weapon"
                value={filters.weapon}
                onChange={changeFilter}
                placeholder="Наприклад, AK-47"
              />
            </div>

            <div className="field">
              <label htmlFor="exterior">Якість предмета</label>

              <select
                id="exterior"
                name="exterior"
                value={filters.exterior}
                onChange={changeFilter}
              >
                <option value="">Будь-яка якість</option>

                {exteriors.map(item => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </div>
          </div>

          <button className="button" type="submit">
            Знайти
          </button>

          {' '}

          <button
            className="button secondary"
            type="button"
            onClick={onReset}
          >
            Скинути
          </button>
        </fieldset>
      </form>

      <p className="note">
        Пошук підтримує неповні назви та друкарські помилки.
      </p>
    </section>
  );
}

function Catalog() {
  const params = new URLSearchParams(window.location.search);

  const initialFilters = {
    ...defaultFilters,
    search: params.get('q') || ''
  };

  const [filters, setFilters] = useState(initialFilters);

  const [matches, setMatches] = useState([]);
  const [items, setItems] = useState([]);

  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [maxPrice, setMaxPrice] = useState('');
  const [sortOrder, setSortOrder] = useState('');

  const busy = useRef(false);
  const loadMoreRef = useRef(null);

  const hasMore = page * PAGE_SIZE < matches.length;

  async function loadPage(list, pageNumber) {
    const start = (pageNumber - 1) * PAGE_SIZE;

    const selected = list.slice(start, start + PAGE_SIZE);

    if (selected.length === 0) return;

    const names = selected.map(item => item.name);

    const batch = await getBatchPrices(names);

    if (!batch.data || typeof batch.data !== 'object') {
      throw new Error('Не вдалося отримати ціни.');
    }

    const newItems = selected.map(item => {
      const priceData = batch.data[item.name];

      return {
        ...item,
        image: priceData?.icon_url || '',
        price: getLowestPrice(priceData)
      };
    });

    setItems(previous =>
      pageNumber === 1
        ? newItems
        : [...previous, ...newItems]
    );

    setPage(pageNumber);
  }

  async function searchCatalog(currentFilters) {
    if (busy.current) return;

    busy.current = true;

    setLoading(true);
    setError('');
    setItems([]);
    setMatches([]);
    setPage(0);

    try {
      const catalog = await loadCatalog();

      const found = findItems(catalog, currentFilters);

      setMatches(found);

      await loadPage(found, 1);

    } catch (error) {
      setError(error.message);

    } finally {
      busy.current = false;
      setLoading(false);
    }
  }

  async function loadMore() {
    if (busy.current || !hasMore) return;

    busy.current = true;

    setLoading(true);
    setError('');

    try {
      await loadPage(matches, page + 1);

    } catch (error) {
      setError(error.message);

    } finally {
      busy.current = false;
      setLoading(false);
    }
  }

  function resetFilters() {
    if (busy.current) return;

    setFilters(defaultFilters);
    setMaxPrice('');
    setSortOrder('');

    searchCatalog(defaultFilters);
  }

  function selectWeapon(weapon) {
    if (busy.current) return;

    const newFilters = {
      ...defaultFilters,
      type: 'weapon',
      weapon: weapon
    };

    setFilters(newFilters);
    setMaxPrice('');
    setSortOrder('');

    searchCatalog(newFilters);
  }

  useEffect(function () {
    searchCatalog(initialFilters);
  }, []);

  useEffect(function () {
    if (!hasMore || loading || error ||
        maxPrice || sortOrder) {
      return;
    }

    const element = loadMoreRef.current;

    if (!element) return;

    const observer = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting) {
        loadMore();
      }
    }, {
      rootMargin: '100px'
    });

    observer.observe(element);

    return function () {
      observer.disconnect();
    };

  }, [page, hasMore, loading, error,
      maxPrice, sortOrder, matches]);

  const visibleItems = items.filter(item => {
    if (maxPrice === '') return true;

    return item.price !== null &&
      item.price <= Number(maxPrice);
  });

  if (sortOrder) {
    visibleItems.sort((a, b) => {
      if (a.price === null && b.price === null) return 0;
      if (a.price === null) return 1;
      if (b.price === null) return -1;

      return sortOrder === 'asc'
        ? a.price - b.price
        : b.price - a.price;
    });
  }

  return (
    <>
      <CategoryMap onSelect={selectWeapon} />

      <CatalogFilters
        filters={filters}
        setFilters={setFilters}
        loading={loading}
        onSearch={() => searchCatalog(filters)}
        onReset={resetFilters}
      />

      <section className="panel">
        <h2>Фільтрація завантажених предметів</h2>

        <div className="price-filters">
          <div className="field">
            <label htmlFor="max-price">
              Максимальна ціна, $
            </label>

            <input
              id="max-price"
              type="number"
              min="0"
              step="0.01"
              value={maxPrice}
              onChange={event =>
                setMaxPrice(event.target.value)
              }
              placeholder="Без обмежень"
            />
          </div>

          <div className="field">
            <label htmlFor="sort-order">
              Сортування за ціною
            </label>

            <select
              id="sort-order"
              value={sortOrder}
              onChange={event =>
                setSortOrder(event.target.value)
              }
            >
              <option value="">За замовчуванням</option>
              <option value="asc">
                Від дешевих до дорогих
              </option>
              <option value="desc">
                Від дорогих до дешевих
              </option>
            </select>
          </div>
        </div>
      </section>

      <section>
        <h2>Предмети</h2>

        <p className="note" role="status">
          Знайдено: {matches.length}.
          Завантажено: {items.length}.
          Показано: {visibleItems.length}.
        </p>

        <div className="catalog-grid">
          {visibleItems.map(item => (
            <SkinCard key={item.name} item={item} />
          ))}
        </div>

        {!loading && !error && visibleItems.length === 0 && (
          <p className="muted">
            Предметів не знайдено.
          </p>
        )}

        {error && (
          <div className="panel error-panel" role="alert">
            <p>{error}</p>
          </div>
        )}

        {loading && (
          <div className="loading-panel" role="status">
            <div className="loader"></div>
            <p>Завантаження предметів...</p>
          </div>
        )}

        <div ref={loadMoreRef} className="load-more">
          {hasMore && !loading && (
            <button
              className="button secondary"
              onClick={loadMore}
            >
              Завантажити ще
            </button>
          )}
        </div>
      </section>
    </>
  );
}

const root = createRoot(
  document.getElementById('catalog-root')
);

root.render(<Catalog />);