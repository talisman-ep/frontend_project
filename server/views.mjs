
import React from 'react';

const h = React.createElement;

function field(id, label, type, name, options = {}) {
  return h('div', { className: 'field' },
    h('label', { htmlFor: id }, label),

    h('input', {
      id,
      type,
      name,
      required: true,
      ...options
    })
  );
}

function csrfField(token) {
  return h('input', {
    type: 'hidden',
    name: 'csrf',
    value: token
  });
}

export function HeaderAccount({ user }) {
  return h('a', {
    className: 'button header-login',
    href: user ? '/profile.html' : '/profile.html#login'
  }, user ? 'Мій профіль' : 'Увійти');
}

export function HomeWelcome({ user }) {
  return h('section', { className: 'panel' },

    h('h2', null, user
      ? `Вітаємо, ${user.username}!`
      : 'Вітаємо у CS2 Skin Hunter!'
    ),

    h('p', { className: 'muted' }, user
      ? 'Ви увійшли у свій обліковий запис.'
      : 'Створіть обліковий запис або увійдіть до системи.'
    ),

    h('a', {
      className: 'text-link',
      href: '/profile.html'
    }, user ? 'Мій профіль →' : 'Вхід та реєстрація →')
  );
}

function LoginForm({ token }) {
  return h('section', {
    className: 'panel',
    id: 'login'
  },

    h('h2', null, 'Вхід'),

    h('form', {
      method: 'post',
      action: '/auth/login'
    },

      csrfField(token),

      field(
        'login-email',
        'Електронна пошта',
        'email',
        'email',
        {
          autoComplete: 'email',
          maxLength: 254
        }
      ),

      field(
        'login-password',
        'Пароль',
        'password',
        'password',
        {
          autoComplete: 'current-password',
          maxLength: 128
        }
      ),

      h('button', {
        className: 'button',
        type: 'submit'
      }, 'Увійти')
    )
  );
}

function RegisterForm({ token }) {
  return h('section', {
    className: 'panel',
    id: 'register'
  },

    h('h2', null, 'Реєстрація'),

    h('form', {
      method: 'post',
      action: '/auth/register'
    },

      csrfField(token),

      field(
        'register-name',
        'Ім’я користувача',
        'text',
        'username',
        {
          autoComplete: 'username',
          minLength: 2,
          maxLength: 40
        }
      ),

      field(
        'register-email',
        'Електронна пошта',
        'email',
        'email',
        {
          autoComplete: 'email',
          maxLength: 254
        }
      ),

      field(
        'register-password',
        'Пароль',
        'password',
        'password',
        {
          autoComplete: 'new-password',
          minLength: 8,
          maxLength: 128
        }
      ),

      field(
        'register-confirm',
        'Повторіть пароль',
        'password',
        'confirm',
        {
          autoComplete: 'new-password',
          minLength: 8,
          maxLength: 128
        }
      ),

      h('button', {
        className: 'button',
        type: 'submit'
      }, 'Зареєструватися')
    )
  );
}

export function Profile({ user, token, flash }) {
  return h('main', {
    className: 'container',
    id: 'main'
  },

    h('section', { className: 'page-intro' },
      h('h1', null, 'Профіль користувача')
    ),

    flash && h('p', {
      className: flash.error ? 'negative' : 'positive',
      role: 'status'
    }, flash.message),

    user
      ? h('section', { className: 'panel' },

          h('h2', null, user.username),

          h('p', null, 'Email: ', user.email),

          h('p', null, 'Роль: ',
            user.role === 'admin'
              ? 'Адміністратор'
              : 'Користувач'
          ),

          h('p', null,
            'Дата реєстрації (UTC): ',
            user.created_at
          ),

          h('form', {
            method: 'post',
            action: '/auth/logout'
          },

            csrfField(token),

            h('button', {
              className: 'button secondary',
              type: 'submit'
            }, 'Вийти')
          )
        )

      : h('div', { className: 'auth-layout' },

          h(LoginForm, { token }),

          h(RegisterForm, { token })
        ),

    h('p', { className: 'note' },
      'На цьому етапі портфель зберігається в браузері, а не в обліковому записі.'
    )
  );
}