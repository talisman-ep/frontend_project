
const API_URL = '/openskin/v1';

async function request(path, options = {}) {
  const controller = new AbortController();

  const timeout = setTimeout(function () {
    controller.abort();
  }, 20000);

  try {
    const response = await fetch(API_URL + path, {
      ...options,
      signal: controller.signal
    });

    if (response.status === 429) {
      throw new Error('Забагато запитів. Спробуйте пізніше.');
    }

    if (!response.ok) {
      throw new Error('Помилка сервера: ' + response.status);
    }

    return await response.json();
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new Error('Перевищено час очікування відповіді.');
    }

    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export function getItems(filters, page = 1, limit = 24) {
  const params = new URLSearchParams({
    page: page,
    limit: limit
  });

  Object.entries(filters).forEach(function ([key, value]) {
    if (value) {
      params.set(key, value);
    }
  });

  return request('/items?' + params.toString());
}

export function getBatchPrices(names) {
  return request('/prices/batch', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      items: names
    })
  });
}

export function getLowestPrice(data) {
  if (!data) return null;

  const prices = ['steam', 'skinport', 'buff', 'youpin', 'csfloat']
    .map(key => data[key])
    .filter(item => item &&
      item.currency === 'USD' &&
      Number.isFinite(item.ask) &&
      item.ask > 0)
    .map(item => item.ask);

  return prices.length > 0 ? Math.min(...prices) : null;
}

export function money(value) {
  return Number.isFinite(value)
    ? '$' + value.toFixed(2)
    : 'Немає ціни';
}