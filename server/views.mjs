import React from 'react';
const h = React.createElement;

function field(id, label, type, name, options = {}) {
  return h('div', { className: 'field' },
    h('label', { htmlFor: id }, label),
    h('input', { id, type, name, required: true, ...options })
  );
}

function csrfField(token) {
  return h('input', { type: 'hidden', name: 'csrf', value: token });
}

export function HeaderAccount({ user }) {
  return h('a', {
    className: 'button header-login',
    href: user ? '/profile.html' : '/profile.html#login'
  }, user ? 'Мій профіль' : 'Увійти');
}

export function HomeWelcome({ user }) {
  return h('section', { className: 'panel' },
    h('h2', null, user ? `Вітаємо, ${user.username}!` : 'Вітаємо у CS2 Skin Hunter!'),
    h('p', { className: 'muted' }, user
      ? 'Ви увійшли у свій обліковий запис.'
      : 'Створіть обліковий запис або увійдіть до системи.'),
    h('a', { className: 'text-link', href: '/profile.html' },
      user ? 'Мій профіль →' : 'Вхід та реєстрація →')
  );
}

function LoginForm({ token }) {
  return h('section', { className: 'panel auth-card', id: 'login' },
    h('p', { className: 'eyebrow' }, 'WELCOME BACK'),
    h('h2', null, 'Вхід в акаунт'),
    h('p', { className: 'muted' }, 'Продовжуй роботу зі своїм портфелем.'),
    h('form', { method: 'post', action: '/auth/login' },
      csrfField(token),
      field('login-email', 'Електронна пошта', 'email', 'email', { autoComplete: 'email', maxLength: 254 }),
      field('login-password', 'Пароль', 'password', 'password', { autoComplete: 'current-password', maxLength: 128 }),
      h('button', { className: 'button auth-submit', type: 'submit' }, 'Увійти →')
    ),
    h('p', { className: 'auth-switch' }, 'Ще немає акаунта? ', h('a', { className: 'text-link', href: '#register' }, 'Зареєструватися'))
  );
}
function RegisterForm({ token }) {
  return h('section', { className: 'panel auth-card', id: 'register' },
    h('p', { className: 'eyebrow' }, 'JOIN SKINHUNTER'),
    h('h2', null, 'Створити акаунт'),
    h('p', { className: 'muted' }, 'Власний портфель, Watchlist та коментарі.'),
    h('form', { method: 'post', action: '/auth/register' },
      csrfField(token),
      field('register-name', 'Ім’я користувача', 'text', 'username', { autoComplete: 'username', minLength: 2, maxLength: 40 }),
      field('register-email', 'Електронна пошта', 'email', 'email', { autoComplete: 'email', maxLength: 254 }),
      field('register-password', 'Пароль (від 8 символів)', 'password', 'password', { autoComplete: 'new-password', minLength: 8, maxLength: 128 }),
      field('register-confirm', 'Повторіть пароль', 'password', 'confirm', { autoComplete: 'new-password', minLength: 8, maxLength: 128 }),
      h('button', { className: 'button auth-submit', type: 'submit' }, 'Зареєструватися →')
    ),
    h('p', { className: 'auth-switch' }, 'Вже маєш акаунт? ', h('a', { className: 'text-link', href: '#login' }, 'Увійти'))
  );
}
function shortcut(title, description, href, symbol) {
  return h('a', { className: 'panel account-shortcut', href },
    h('span', { className: 'shortcut-icon', 'aria-hidden': true }, symbol),
    h('h3', null, title), h('p', { className: 'muted' }, description),
    h('span', { className: 'text-link' }, 'Відкрити →'));
}
export function Profile({ user, token, flash }) {
  const date = user?.created_at ? new Date(user.created_at.replace(' ', 'T') + 'Z') : null;
  const dateText = date && !Number.isNaN(date.getTime())
    ? new Intl.DateTimeFormat('uk-UA', { dateStyle: 'long', timeZone: 'UTC' }).format(date) : user?.created_at;
  return h('main', { className: 'container', id: 'main' },
    h('section', { className: 'account-intro' },
      h('p', { className: 'eyebrow' }, 'COUNTER-STRIKE 2 / ACCOUNT'),
      h('h1', null, user ? 'Твій ' : 'Твій доступ до ', h('span', null, user ? 'профіль.' : 'ринку CS2.')),
      h('p', { className: 'muted' }, user ? 'Керуй своїм обліковим записом та колекцією.' : 'Увійди або створи обліковий запис.')),
    flash && h('p', { className: `auth-feedback ${flash.error ? 'negative' : 'positive'}`, role: 'status' }, flash.message),
    user ? h(React.Fragment, null,
      h('section', { className: 'panel profile-card' },
        h('div', { className: 'profile-identity' },
          h('div', { className: 'account-avatar', 'aria-hidden': true }, Array.from(user.username)[0]?.toUpperCase() || '?'),
          h('div', { className: 'identity-text' }, h('h2', null, user.username), h('span', { className: 'role-tag' }, user.role === 'admin' ? 'Адміністратор' : 'Користувач')),
          h('form', { method: 'post', action: '/auth/logout' }, csrfField(token), h('button', { className: 'button secondary', type: 'submit' }, 'Вийти'))),
        h('dl', { className: 'profile-details' },
          h('div', null, h('dt', null, 'Електронна пошта'), h('dd', null, user.email)),
          h('div', null, h('dt', null, 'Дата реєстрації (UTC)'), h('dd', null, dateText)),
          h('div', null, h('dt', null, 'Статус сесії'), h('dd', { className: 'positive' }, 'Активна')))),
      h('h2', null, 'Твої інструменти'),
      h('div', { className: 'account-shortcuts' },
        shortcut('Портфель', 'Вартість, PnL та аналітика.', '/portfolio.html', '▤'),
        shortcut('Watchlist', 'Предмети, за якими спостерігаєш.', '/community.html#/watchlist', '☆'),
        shortcut('Коментарі', 'Обговорюй предмети спільноти.', '/community.html#/comments', '▱'),
        user.role === 'admin' && shortcut('Адмінпанель', 'Користувачі та модерація.', '/community.html#/admin', '⚙')),
      h('p', { className: 'note' }, 'Портфель і Watchlist зберігаються у твоєму обліковому записі.'))
    : h('div', { className: 'auth-shell' },
      h('aside', { className: 'auth-story' },
        h('span', { className: 'eyebrow' }, 'YOUR MARKET TOOLKIT'),
        h('h2', null, 'Усе для твоєї колекції.'),
        h('p', { className: 'muted' }, 'Один акаунт для роботи з ринком скінів Counter-Strike 2.'),
        h('ul', null, h('li', null, 'Персональний портфель і ROI'), h('li', null, 'Watchlist з ринковими цінами'), h('li', null, 'Обговорення предметів'))),
      h('div', { className: 'auth-forms' }, h(RegisterForm, { token }), h(LoginForm, { token })))
  );
}
