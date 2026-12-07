import { db } from './db.mjs';
const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error('Використання: node server/make-admin.mjs email');
  process.exitCode = 1;
} else {
  const result = db.prepare("UPDATE users SET role='admin' WHERE email=?").run(email);
  if (!result.changes) {
    console.error('Користувача не знайдено. Спочатку зареєструйте акаунт.');
    process.exitCode = 1;
  } else console.log('Роль адміністратора надано.');
}