const id = { name: 'id', in: 'path', required: true, schema: { type: 'integer' } };
const csrf = { name: 'X-CSRF-Token', in: 'header', required: true, schema: { type: 'string' } };
const item = { type: 'object', required: ['name'], properties: { name: { type: 'string', example: 'AK-47 | Redline (Field-Tested)' } } };
const position = { type: 'object', required: ['name', 'quantity', 'buyPrice', 'date', 'note'], properties: {
  ...item.properties, quantity: { type: 'integer', example: 1 }, buyPrice: { type: 'number', example: 15 }, date: { type: 'string', format: 'date' }, note: { type: 'string' }
} };
function operation(summary, { auth = true, write = false, params = [], body, created = false } = {}) {
  return {
    summary, security: auth ? [{ session: [] }] : [],
    parameters: [...params, ...(write ? [csrf] : [])],
    ...(body ? { requestBody: { required: true, content: { 'application/json': { schema: body } } } } : {}),
    responses: { [created ? '201' : '200']: { description: 'Успішно' }, '400': { description: 'Некоректні дані' }, '401': { description: 'Потрібен вхід' }, '403': { description: 'Недостатньо прав або CSRF' }, '404': { description: 'Не знайдено' }, '409': { description: 'Конфлікт' } }
  };
}
export const apiDocument = {
  openapi: '3.0.3',
  info: { title: 'CS2 Skin Hunter API', version: '1.0.0', description: 'Увійдіть через /profile.html. GET /api/me повертає CSRF-токен для POST, PUT і DELETE. Cookie додається браузером автоматично.' },
  components: { securitySchemes: { session: { type: 'apiKey', in: 'cookie', name: 'cs2.sid' } } },
  paths: {
    '/api/me': { get: operation('Поточний користувач і CSRF', { auth: false }) },
    '/api/portfolio': { get: operation('Мій портфель'), post: operation('Додати позицію', { write: true, body: position, created: true }) },
    '/api/portfolio/import': { post: operation('Імпортувати позиції', { write: true, created: true, body: { type: 'object', required: ['items'], properties: { items: { type: 'array', items: position } } } }) },
    '/api/portfolio/{id}': { put: operation('Редагувати позицію', { write: true, params: [id], body: position }), delete: operation('Видалити позицію', { write: true, params: [id] }) },
    '/api/watchlist': { get: operation('Мій Watchlist'), post: operation('Додати до Watchlist', { write: true, body: item, created: true }) },
    '/api/watchlist/{id}': { delete: operation('Видалити зі списку', { write: true, params: [id] }) },
    '/api/comments': { get: operation('Коментарі предмета', { auth: false, params: [{ name: 'item', in: 'query', required: true, schema: { type: 'string' } }, { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } }] }), post: operation('Додати коментар', { write: true, created: true, body: { type: 'object', required: ['name', 'text'], properties: { ...item.properties, text: { type: 'string' } } } }) },
    '/api/comments/{id}': { delete: operation('Видалити власний коментар або модерація', { write: true, params: [id] }) },
    '/api/admin/users': { get: operation('Користувачі (admin)') },
    '/api/admin/users/{id}': { delete: operation('Видалити звичайного користувача (admin)', { write: true, params: [id] }) },
    '/api/admin/comments': { get: operation('Останні 100 коментарів (admin)') }
  }
};