
import express from 'express';
import session from 'express-session';
import React from 'react';

import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';

import {
  createUser,
  findByEmail,
  getUser,
  verifyPassword
} from './db.mjs';

import {
  HeaderAccount,
  HomeWelcome,
  Profile
} from './views.mjs';

const app = express();

const dist = fileURLToPath(
  new URL('../dist/', import.meta.url)
);

const port = 5173;

app.disable('x-powered-by');

app.use(express.urlencoded({
  extended: false,
  limit: '16kb'
}));

app.use(express.json({
  limit: '256kb'
}));

app.use(session({
  name: 'cs2.sid',

  secret: process.env.SESSION_SECRET ||
    randomBytes(32).toString('hex'),

  resave: false,
  saveUninitialized: false,

  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 24 * 60 * 60 * 1000
  }
}));

// Серверний рендеринг

function render(Component, props) {
  return renderToStaticMarkup(
    React.createElement(Component, props)
  );
}

function currentUser(req) {
  return req.session.userId
    ? getUser(req.session.userId)
    : null;
}

function showPage(req, res, page) {
  const user = currentUser(req);

  let html = readFileSync(
    join(dist, page),
    'utf8'
  );

  html = html.replace(
    /<a\b[^>]*class="button header-login"[^>]*>[\s\S]*?<\/a>/,
    () => render(HeaderAccount, { user })
  );

  if (page === 'index.html') {
    html = html.replace(
      /<main\b[^>]*>/,
      tag => tag + render(HomeWelcome, { user })
    );
  }

  if (page === 'profile.html') {
    req.session.csrf ||= randomBytes(32).toString('hex');

    const flash = req.session.flash;

    delete req.session.flash;

    html = html.replace(
      /<main\b[^>]*>[\s\S]*?<\/main>/,

      () => render(Profile, {
        user,
        token: req.session.csrf,
        flash
      })
    );
  }

  res.set('Cache-Control', 'no-store');
  res.type('html').send(html);
}

app.get('/', (req, res) => {
  showPage(req, res, 'index.html');
});

const pages = [
  'index.html',
  'catalog.html',
  'item.html',
  'portfolio.html',
  'profile.html'
];

for (const page of pages) {
  app.get('/' + page, (req, res) => {
    showPage(req, res, page);
  });
}

// Повідомлення та перевірка запитів

function flash(req, res, message, error, section) {
  req.session.flash = { message, error };

  res.redirect(303, '/profile.html#' + section);
}

function csrfCheck(req, res, next) {
  if (!req.session.csrf ||
      req.body?.csrf !== req.session.csrf) {

    return res.status(403).send(
      'Недійсний запит. Відкрийте профіль повторно.'
    );
  }

  next();
}

// Реєстрація

app.post('/auth/register', csrfCheck, (req, res) => {
  if (currentUser(req)) {
    return res.redirect(303, '/profile.html');
  }

  const username = String(
    req.body.username || ''
  ).trim();

  const email = String(
    req.body.email || ''
  ).trim().toLowerCase();

  const password = req.body.password;

  if (username.length < 2 ||
      username.length > 40 ||
      email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      typeof password !== 'string' ||
      password.length < 8 ||
      password.length > 128 ||
      password !== req.body.confirm) {

    return flash(
      req,
      res,
      'Перевірте поля реєстрації та повтор пароля.',
      true,
      'register'
    );
  }

  if (findByEmail(email)) {
    return flash(
      req,
      res,
      'Ця електронна пошта вже зареєстрована.',
      true,
      'register'
    );
  }

  createUser(username, email, password);

  flash(
    req,
    res,
    'Реєстрація успішна. Тепер увійдіть.',
    false,
    'login'
  );
});

// Вхід

app.post('/auth/login', csrfCheck, (req, res, next) => {
  if (currentUser(req)) {
    return res.redirect(303, '/profile.html');
  }

  const email = String(
    req.body.email || ''
  ).trim().toLowerCase();

  const password = req.body.password;

  const user = findByEmail(email);

  if (!user ||
      typeof password !== 'string' ||
      password.length > 128 ||
      !verifyPassword(password, user.password_hash)) {

    return flash(
      req,
      res,
      'Неправильний email або пароль.',
      true,
      'login'
    );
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

// Вихід

app.post('/auth/logout', csrfCheck, (req, res, next) => {
  req.session.destroy(error => {
    if (error) return next(error);

    res.clearCookie('cs2.sid', { path: '/' });

    res.redirect(303, '/profile.html');
  });
});

// Проксі для OpenSkin API

async function openSkinProxy(req, res) {
  const path = req.path.replace(/^\/openskin/, '');

  const query = new URL(
    req.originalUrl,
    'http://localhost'
  ).search;

  try {
    const options = {
      method: req.method,
      signal: AbortSignal.timeout(20000)
    };

    if (req.method === 'POST') {
      options.headers = {
        'Content-Type': 'application/json'
      };

      options.body = JSON.stringify(req.body);
    }

    const response = await fetch(
      'https://api.openskin.dev' + path + query,
      options
    );

    const body = await response.text();

    res.status(response.status)
      .type('application/json')
      .send(body);

  } catch (error) {
    res.status(502).json({
      error: 'OpenSkin API недоступний.'
    });
  }
}

app.get([
  '/openskin/v1/items',
  '/openskin/v1/prices'
], openSkinProxy);

app.post(
  '/openskin/v1/prices/batch',
  openSkinProxy
);

// Статичні файли та обробка помилок

app.use(express.static(dist, {
  index: false
}));

app.use((error, req, res, next) => {
  console.error(error.message);

  res.status(500).send('Помилка сервера.');
});

app.listen(port, '127.0.0.1', () => {
  console.log(
    `CS2 Skin Hunter: http://localhost:${port}`
  );
});