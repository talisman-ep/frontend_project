
import React, { useState, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { getItems, getBatchPrices, getLowestPrice, money } from './api.js';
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

function getItemName(item) {
  if (typeof item === 'string') return item;

  return item.market_hash_name || item.item || item.name;
}

function SkinCard({ item }) {
  const [imageFailed, setImageFailed] = useState(false);

  const link = 'item.html?item=' + encodeURIComponent(item.name);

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
            <span className="muted">Зображення недоступне</span>
          )}
        </div>

        <h3>{item.name}</h3>
      </a>

      <p className="condition">{item.exterior || ''}</p>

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
  function selectWeapon(event, weapon) {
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
          alt="Гвинтівки, снайперські гвинтівки та пістолети"
        />

        <map name="category-map">
          <area
            shape="rect"
            coords="0,0,95,107"
            href="#catalog-filters"
            alt="AK-47"
            onClick={event => selectWeapon(event, 'AK-47')}
          />

          <area
            shape="rect"
            coords="96,0,191,107"
            href="#catalog-filters"
            alt="AWP"
            onClick={event => selectWeapon(event, 'AWP')}
          />

          <area
            shape="rect"
            coords="192,0,287,107"
            href="#catalog-filters"
            alt="USP-S"
            onClick={event => selectWeapon(event, 'USP-S')}
          />
        </map>

        <figcaption>
          Швидкий пошук популярних видів зброї.
        </figcaption>
      </figure>

      <ul className="category-list">
        <li>
          <a href="#catalog-filters"
             onClick={event => selectWeapon(event, 'AK-47')}>
            AK-47
          </a>
        </li>

        <li>
          <a href="#catalog-filters"
             onClick={event => selectWeapon(event, 'AWP')}>
            AWP
          </a>
        </li>

        <li>
          <a href="#catalog-filters"
             onClick={event => selectWeapon(event, 'USP-S')}>
            USP-S
          </a>
        </li>
      </ul>
    </section>
  );
}

function CatalogFilters({ filters, setFilters, loading, onSearch, onReset }) {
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
        <fieldset disabled={loading} className="market-fieldset">
          <div className="real-filters">
            <div className="field">
              <label htmlFor="search">Назва предмета</label>

              <input
                id="search"
                name="search"
                type="search"
                value={filters.search}
                onChange={changeFilter}
                placeholder="Наприклад, Redline"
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
                {Object.entries(categories).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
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
  const [activeFilters, setActiveFilters] = useState(initialFilters);
  const [items, setItems] = useState([]);

  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [maxPrice, setMaxPrice] = useState('');
  const [sortOrder, setSortOrder] = useState('');

  const busy = useRef(false);
  const loadMoreRef = useRef(null);

  async function loadItems(currentFilters, currentPage, append = false) {
    if (busy.current) return;

    busy.current = true;
    setLoading(true);
    setError('');

    if (!append) {
      setItems([]);
      setHasMore(false);
    }

    try {
      const result = await getItems(
        currentFilters,
        currentPage,
        PAGE_SIZE
      );

      const list = Array.isArray(result)
        ? result
        : result.items || result.data;

      if (!Array.isArray(list)) {
        throw new Error('Некоректна відповідь каталогу.');
      }

      const names = [...new Set(
        list.map(getItemName)
          .filter(name => typeof name === 'string' && name.length > 0)
      )];

      if (list.length > 0 && names.length === 0) {
        throw new Error('Не вдалося отримати назви предметів.');
      }

      let prices = {};

      if (names.length > 0) {
        const batch = await getBatchPrices(names);

        prices = batch.data || {};

        if (Array.isArray(batch.results)) {
          batch.results.forEach(item => {
            if (item.item) {
              prices[item.item] = item;
            }
          });
        }
      }

      const newItems = names.map(name => {
        const item = list.find(value => getItemName(value) === name);
        const priceData = prices[name];

        return {
          name: name,
          image: priceData?.icon_url || item?.icon_url || '',
          exterior: item?.exterior || '',
          price: getLowestPrice(priceData)
        };
      });

      setItems(previous => {
        if (!append) return newItems;

        const existingNames = new Set(
          previous.map(item => item.name)
        );

        return [
          ...previous,
          ...newItems.filter(item => !existingNames.has(item.name))
        ];
      });

      setPage(currentPage);
      setActiveFilters(currentFilters);

      const total = result.total ?? result.pagination?.total;

      setHasMore(
        list.length > 0 &&
        (Number.isFinite(total)
          ? currentPage * PAGE_SIZE < total
          : list.length === PAGE_SIZE)
      );

    } catch (error) {
      setError(error.message || 'Не вдалося завантажити каталог.');
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }

  function searchItems() {
    setMaxPrice('');
    loadItems(filters, 1);
  }

  function resetFilters() {
    setFilters(defaultFilters);
    setMaxPrice('');
    setSortOrder('');

    loadItems(defaultFilters, 1);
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
    loadItems(newFilters, 1);
  }

  function loadMore() {
    if (hasMore && !loading) {
      loadItems(activeFilters, page + 1, true);
    }
  }

  useEffect(function () {
    loadItems(initialFilters, 1);
  }, []);

  useEffect(function () {
    if (!hasMore || loading || error || maxPrice || sortOrder) {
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
  }, [page, hasMore, loading, error, maxPrice, sortOrder]);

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
        onSearch={searchItems}
        onReset={resetFilters}
      />

      <section className="panel">
        <h2>Фільтрація завантажених предметів</h2>

        <div className="price-filters">
          <div className="field">
            <label htmlFor="max-price">Максимальна ціна, $</label>

            <input
              id="max-price"
              type="number"
              min="0"
              step="0.01"
              value={maxPrice}
              onChange={event => setMaxPrice(event.target.value)}
              placeholder="Без обмежень"
            />
          </div>

          <div className="field">
            <label htmlFor="sort-order">Сортування за ціною</label>

            <select
              id="sort-order"
              value={sortOrder}
              onChange={event => setSortOrder(event.target.value)}
            >
              <option value="">За замовчуванням</option>
              <option value="asc">Від дешевих до дорогих</option>
              <option value="desc">Від дорогих до дешевих</option>
            </select>
          </div>
        </div>
      </section>

      <section>
        <h2>Предмети</h2>

        <p className="note" role="status">
          Завантажено: {items.length}. Показано: {visibleItems.length}.
        </p>

        <div className="catalog-grid">
          {visibleItems.map(item => (
            <SkinCard key={item.name} item={item} />
          ))}
        </div>

        {!loading && !error && visibleItems.length === 0 && (
          <p className="muted">
            Предметів не знайдено серед завантажених результатів.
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
            <button className="button secondary" onClick={loadMore}>
              Завантажити ще
            </button>
          )}
        </div>
      </section>
    </>
  );
}

const root = createRoot(document.getElementById('catalog-root'));

root.render(<Catalog />);