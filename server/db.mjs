
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const folder = new URL('./data/', import.meta.url);

mkdirSync(folder, { recursive: true });

const db = new DatabaseSync(new URL('users.sqlite', folder));

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )
`);

function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');

  return salt + ':' + hash;
}

export function createUser(username, email, password) {
  const query = db.prepare(`
    INSERT INTO users (username, email, password_hash)
    VALUES (?, ?, ?)
  `);

  query.run(username, email, hashPassword(password));
}

export function findByEmail(email) {
  return db.prepare(
    'SELECT * FROM users WHERE email = ?'
  ).get(email);
}

export function getUser(id) {
  return db.prepare(`
    SELECT id, username, email, role, created_at
    FROM users WHERE id = ?
  `).get(id);
}

export function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(':');

  const expected = Buffer.from(hash, 'hex');
  const actual = scryptSync(password, salt, 64);

  return expected.length === actual.length &&
    timingSafeEqual(expected, actual);
}