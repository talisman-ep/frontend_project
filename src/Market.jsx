
import React, { useState, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';

const API_URL = 'https://api.openskin.dev/v1/prices';

const examples = [
  'AK-47 | Redline (Field-Tested)',
  'AWP | Asiimov (Field-Tested)',
  'USP-S | Kill Confirmed (Minimal Wear)',
  'M4A1-S | Printstream (Field-Tested)',
  'AK-47 | Asiimov (Field-Tested)',
  'AWP | Dragon Lore (Factory New)'
];

const marketplaces = {
  steam: 'Steam',
  skinport: 'Skinport',
  buff: 'BUFF163',
  youpin: 'Youpin',
  csfloat: 'CSFloat'
};

function money(value) {
  return Number.isFinite(value)
    ? '$' + value.toFixed(2)
    : '—';
}

function formatDate(value) {
  const date = new Date(value);

  if (!value || Number.isNaN(date.getTime())) {
    return '—';
  }

  return date.toLocaleString('uk-UA');
}

function getPrices(data) {
  return Object.keys(marketplaces)
    .map(function (key) {
      return {
        name: marketplaces[key],
        price: data.prices[key]?.ask,
        currency: data.prices[key]?.currency,
        updated: data.prices[key]?.updated_at
      };
    })
    .filter(function (item) {
      return Number.isFinite(item.price) &&
        item.price > 0 && item.currency === 'USD';
    })
    .sort(function (a, b) {
      return a.price - b.price;
    });
}

function PriceSearch({ name, setName, loading, onSearch }) {
  function handleSubmit(event) {
    event.preventDefault();
    onSearch(name);
  }

  return (
    <section className="panel">
      <h2>Пошук предмета</h2>

      <form onSubmit={handleSubmit}>
        <fieldset disabled={loading} className="market-fieldset">
          <div className="field">
            <label htmlFor="market-name">
              Назва предмета з урахуванням якості
            </label>

            <input
              id="market-name"
              type="text"
              list="skin-examples"
              value={name}
              onChange={event => setName(event.target.value)}
              placeholder="AK-47 | Redline (Field-Tested)"
              required
            />

            <datalist id="skin-examples">
              {examples.map(item => (
                <option key={item} value={item} />
              ))}
            </datalist>
          </div>

          <button className="button" type="submit">
            {loading ? 'Завантаження...' : 'Отримати ціни'}
          </button>
        </fieldset>
      </form>
    </section>
  );
}

function SkinInfo({ data, prices }) {
  const [imageFailed, setImageFailed] = useState(false);
  const lowest = prices[0];

  return (
    <section className="panel item-overview">
      <div className="market-image">
        {data.icon_url && !imageFailed ? (
          <img
            src={data.icon_url}
            alt={data.item}
            onError={() => setImageFailed(true)}
          />
        ) : (
          <p className="muted">Зображення недоступне</p>
        )}
      </div>

      <div>
        <p className="eyebrow">ІГРОВИЙ ПРЕДМЕТ</p>
        <h2>{data.item}</h2>

        {lowest ? (
          <>
            <p className="market-price">
              {money(lowest.price)}
            </p>
            <p className="muted">
              Найнижча доступна ціна: {lowest.name}
            </p>
          </>
        ) : (
          <p className="muted">Ціни відсутні.</p>
        )}

        <p className="note">
          Оновлено: {formatDate(data.updated_at)}
        </p>
      </div>
    </section>
  );
}

function PriceTable({ prices }) {
  return (
    <section className="panel">
      <h2>Порівняння цін</h2>

      {prices.length === 0 ? (
        <p className="muted">Немає доступних цін у USD.</p>
      ) : (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Майданчик</th>
                <th scope="col">Ціна</th>
                <th scope="col">Різниця</th>
                <th scope="col">Оновлено</th>
              </tr>
            </thead>

            <tbody>
              {prices.map((item, index) => (
                <tr key={item.name}>
                  <th scope="row">{item.name}</th>

                  <td className={index === 0 ? 'positive' : ''}>
                    {money(item.price)}
                  </td>

                  <td>
                    {index === 0
                      ? 'Найнижча'
                      : '+' + money(item.price - prices[0].price)}
                  </td>

                  <td>{formatDate(item.updated)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function MarketMetrics({ data }) {
  const steam = data.prices.steam;
  const metrics = data.metrics?.steam;

  const liquidity = metrics?.liquidity_score;
  const volume = steam?.volume_24h;
  const volatility = metrics?.volatility?.['7d'];

  return (
    <section>
      <h2>Ринкові показники Steam</h2>

      <div className="summary">
        <div className="card">
          <h2>Ліквідність</h2>
          <p className="summary-value">
            {Number.isFinite(liquidity) ? liquidity + '/100' : '—'}
          </p>
        </div>

        <div className="card">
          <h2>Продажі за 24 години</h2>
          <p className="summary-value">
            {Number.isFinite(volume) ? volume : '—'}
          </p>
        </div>

        <div className="card">
          <h2>Волатильність за 7 днів</h2>
          <p className="summary-value">
            {Number.isFinite(volatility) ? volatility + '%' : '—'}
          </p>
        </div>
      </div>
    </section>
  );
}

function Loader() {
  return (
    <div className="panel loading-panel" role="status">
      <div className="loader"></div>
      <p>Отримання ринкових даних...</p>
    </div>
  );
}

function Market() {
  const params = new URLSearchParams(window.location.search);
  const initialName = params.get('item') || examples[0];

  const [name, setName] = useState(initialName);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const busy = useRef(false);

  async function loadPrices(itemName) {
    if (busy.current || !itemName.trim()) {
      return;
    }

    busy.current = true;
    setLoading(true);
    setError('');
    setData(null);

    const controller = new AbortController();

    const timeout = setTimeout(function () {
      controller.abort();
    }, 15000);

    try {
      const url = API_URL + '?item=' +
        encodeURIComponent(itemName.trim());

      const response = await fetch(url, {
        signal: controller.signal
      });

      if (response.status === 404) {
        throw new Error('Предмет не знайдено.');
      }

      if (response.status === 429) {
        throw new Error('Забагато запитів. Спробуйте пізніше.');
      }

      if (!response.ok) {
        throw new Error('Помилка сервера: ' + response.status);
      }

      const result = await response.json();

      if (!result.item || !result.prices ||
          typeof result.prices !== 'object') {
        throw new Error('Сервер повернув некоректні дані.');
      }

      setData(result);
    } catch (error) {
      if (error.name === 'AbortError') {
        setError('Перевищено час очікування відповіді.');
      } else if (error instanceof TypeError) {
        setError('Не вдалося підключитися до OpenSkin API.');
      } else {
        setError(error.message);
      }
    } finally {
      clearTimeout(timeout);
      busy.current = false;
      setLoading(false);
    }
  }

  useEffect(function () {
    loadPrices(initialName);
  }, []);

  const prices = data ? getPrices(data) : [];

  return (
    <>
      <PriceSearch
        name={name}
        setName={setName}
        loading={loading}
        onSearch={loadPrices}
      />

      {loading && <Loader />}

      {error && (
        <div className="panel error-panel" role="alert">
          <p>{error}</p>
        </div>
      )}

      {data && (
        <>
          <SkinInfo
            key={data.item + data.updated_at}
            data={data}
            prices={prices}
          />

          <section className="panel lab6-item-actions">
            <h2>Дії з предметом</h2>
            <a className="button" href={'portfolio.html?item=' + encodeURIComponent(data.item) + '#add-title'}>Додати до портфеля</a>{' '}
            <a className="button secondary" href={'community.html#/watchlist?item=' + encodeURIComponent(data.item)}>До Watchlist</a>{' '}
            <a className="button secondary" href={'community.html#/comments?item=' + encodeURIComponent(data.item)}>Коментарі</a>
          </section>

          <PriceTable prices={prices} />

          <MarketMetrics data={data} />
        </>
      )}
    </>
  );
}

const root = createRoot(document.getElementById('market-root'));
root.render(<Market />);