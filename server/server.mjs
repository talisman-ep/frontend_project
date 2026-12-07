import express from 'express';
import session from 'express-session';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { createUser, findByEmail, getUser, verifyPassword } from './db.mjs';
import { HeaderAccount, HomeWelcome, Profile } from './views.mjs';
import portfolio from './portfolio.mjs';
import watchlist from './watchlist.mjs';
import comments from './comments.mjs';
import admin from './admin.mjs';
import swaggerUi from 'swagger-ui-express';
import { apiDocument } from './swagger.mjs';

const app = express();
const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const port = 5173;

app.disable('x-powered-by');
app.use(express.urlencoded({ extended: false, limit: '16kb' }));
app.use(express.json({ limit: '256kb' }));
app.use(session({
  name: 'cs2.sid',
  secret: process.env.SESSION_SECRET || randomBytes(32).toString('hex'),
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', maxAge: 24 * 60 * 60 * 1000 }
}));

function render(Component, props) {
  return renderToStaticMarkup(React.createElement(Component, props));
}

function currentUser(req) {
  return req.session.userId ? getUser(req.session.userId) : null;
}

function showPage(req, res, page) {
  const user = currentUser(req);
  let html = readFileSync(join(dist, page), 'utf8');
  html = html.replace(/<a\b[^>]*class="button header-login"[^>]*>[\s\S]*?<\/a>/,
    () => render(HeaderAccount, { user }));
  if (page === 'index.html') {
    html = html.replace(/<main\b[^>]*>/, tag => tag + render(HomeWelcome, { user }));
  }
  if (page === 'profile.html') {
    req.session.csrf ||= randomBytes(32).toString('hex');
    const flash = req.session.flash;
    delete req.session.flash;
    html = html.replace(/<main\b[^>]*>[\s\S]*?<\/main>/,
      () => render(Profile, { user, token: req.session.csrf, flash }));
  }
  html = html.replaceAll('catalog.html#watchlist', 'community.html#/watchlist');
  if (user?.role === 'admin') {
    html = html.replace('</nav>', '<a href="/community.html#/admin">Адмінпанель</a></nav>');
  }
  res.set('Cache-Control', 'no-store');
  res.type('html').send(html);
}

app.get('/', (req, res) => showPage(req, res, 'index.html'));
for (const page of ['index.html', 'catalog.html', 'item.html', 'portfolio.html', 'profile.html', 'community.html']) {
  app.get('/' + page, (req, res) => showPage(req, res, page));
}

function flash(req, res, message, error, section) {
  req.session.flash = { message, error };
  res.redirect(303, '/profile.html#' + section);
}

function csrfCheck(req, res, next) {
  if (!req.session.csrf || req.body?.csrf !== req.session.csrf) {
    return res.status(403).send('Недійсний запит. Відкрийте профіль повторно.');
  }
  next();
}

app.post('/auth/register', csrfCheck, (req, res) => {
  if (currentUser(req)) return res.redirect(303, '/profile.html');
  const username = String(req.body.username || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = req.body.password;
  if (username.length < 2 || username.length > 40 || email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      typeof password !== 'string' || password.length < 8 || password.length > 128 ||
      password !== req.body.confirm) {
    return flash(req, res, 'Перевірте поля реєстрації та повтор пароля.', true, 'register');
  }
  if (findByEmail(email)) {
    return flash(req, res, 'Ця електронна пошта вже зареєстрована.', true, 'register');
  }
  createUser(username, email, password);
  flash(req, res, 'Реєстрація успішна. Тепер увійдіть.', false, 'login');
});

app.post('/auth/login', csrfCheck, (req, res, next) => {
  if (currentUser(req)) return res.redirect(303, '/profile.html');
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = req.body.password;
  const user = findByEmail(email);
  if (!user || typeof password !== 'string' || password.length > 128 ||
      !verifyPassword(password, user.password_hash)) {
    return flash(req, res, 'Неправильний email або пароль.', true, 'login');
  }
  req.session.regenerate(error => {
    if (error) return next(error);
    req.session.userId = user.id;
    req.session.save(error => {
      if (error) return next(error);
      res.redirect(303, '/profile.html');
    });
  });
});

app.post('/auth/logout', csrfCheck, (req, res, next) => {
  req.session.destroy(error => {
    if (error) return next(error);
    res.clearCookie('cs2.sid', { path: '/' });
    res.redirect(303, '/profile.html');
  });
});

async function openSkinProxy(req, res) {
  const path = req.path.replace(/^\/openskin/, '');
  const query = new URL(req.originalUrl, 'http://localhost').search;
  try {
    const options = { method: req.method, signal: AbortSignal.timeout(20000) };
    if (req.method === 'POST') {
      options.headers = { 'Content-Type': 'application/json' };
      options.body = JSON.stringify(req.body);
    }
    const response = await fetch('https://api.openskin.dev' + path + query, options);
    const body = await response.text();
    res.status(response.status).type('application/json').send(body);
  } catch (error) {
    res.status(502).json({ error: 'OpenSkin API недоступний.' });
  }
}

app.get(['/openskin/v1/items', '/openskin/v1/prices'], openSkinProxy);
app.post('/openskin/v1/prices/batch', openSkinProxy);
// Власне REST API: сесія та CSRF для запитів, що змінюють дані.
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  req.user = currentUser(req);
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    if (!req.user) return res.status(401).json({ error: 'Спочатку увійдіть.' });
    if (!req.session.csrf || req.get('X-CSRF-Token') !== req.session.csrf) {
      return res.status(403).json({ error: 'Недійсний CSRF-токен. Оновіть сторінку.' });
    }
  }
  next();
});
app.get('/api/me', (req, res) => {
  req.session.csrf ||= randomBytes(32).toString('hex');
  res.json({ user: req.user || null, csrf: req.session.csrf });
});
app.use('/api/portfolio', portfolio);
app.use('/api/watchlist', watchlist);
app.use('/api/comments', comments);
app.use('/api/admin', admin);
app.use('/api', (req, res) => res.status(404).json({ error: 'Маршрут API не знайдено.' }));
app.use('/docs', swaggerUi.serve, swaggerUi.setup(apiDocument));

app.use(express.static(dist, { index: false }));
app.use((error, req, res, next) => {
  console.error(error.message);
  if (req.originalUrl.startsWith('/api/')) return res.status(error.status || 500).json({ error: 'Помилка сервера або запиту.' });
  res.status(500).send('Помилка сервера.');
});
app.listen(port, '127.0.0.1', () => console.log(`CS2 Skin Hunter: http://localhost:${port}`));