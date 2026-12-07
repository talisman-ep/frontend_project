import { readFileSync } from 'node:fs';

const catalog = JSON.parse(readFileSync(
  new URL('../public/data/catalog.json', import.meta.url), 'utf8'
));
const names = new Set(catalog.map(item => item.name));

export function validName(name) {
  return typeof name === 'string' && names.has(name);
}

export function requireUser(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Спочатку увійдіть в акаунт.' });
  next();
}

export function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ error: 'Потрібні права адміністратора.' });
  }
  next();
}

export function validId(value) {
  return /^[1-9]\d*$/.test(String(value)) && Number.isSafeInteger(Number(value));
}

export function today() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function validPosition(item) {
  if (!item || !validName(item.name)) return false;
  const { quantity, buyPrice, date, note } = item;
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10000 ||
      !Number.isFinite(buyPrice) || buyPrice < 0.01 || buyPrice > 1000000 ||
      Math.abs(buyPrice * 100 - Math.round(buyPrice * 100)) > 0.000001 ||
      typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      date < '2013-08-14' || date > today() ||
      typeof note !== 'string' || note.length > 500) return false;
  const parsed = new Date(date + 'T00:00:00Z');
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}