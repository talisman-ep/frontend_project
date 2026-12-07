let token = '';

export async function api(path, method = 'GET', data) {
  const headers = {};
  if (data !== undefined) headers['Content-Type'] = 'application/json';
  if (method !== 'GET') headers['X-CSRF-Token'] = token;
  const response = await fetch('/api' + path, {
    method, headers, credentials: 'same-origin',
    body: data === undefined ? undefined : JSON.stringify(data)
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Помилка API.');
  return result;
}

export async function getAccount() {
  const result = await api('/me');
  token = result.csrf;
  return result.user;
}