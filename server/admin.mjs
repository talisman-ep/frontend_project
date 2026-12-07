import { Router } from 'express';
import { db } from './db.mjs';
import { requireUser, requireAdmin, validId } from './api-common.mjs';

const router = Router();
router.use(requireUser, requireAdmin);

router.get('/users', (req, res) => {
  res.json(db.prepare('SELECT id, username, email, role, created_at FROM users ORDER BY id').all());
});

router.get('/comments', (req, res) => {
  res.json(db.prepare(`SELECT c.id, c.name, c.text, c.created_at, u.username
    FROM comments c JOIN users u ON u.id=c.user_id ORDER BY c.id DESC LIMIT 100`).all());
});

router.delete('/users/:id', (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ error: 'Некоректний ID.' });
  const id = Number(req.params.id);
  if (id === req.user.id) return res.status(400).json({ error: 'Не можна видалити власний акаунт.' });
  const result = db.prepare("DELETE FROM users WHERE id=? AND role='user'").run(id);
  if (!result.changes) return res.status(404).json({ error: 'Звичайного користувача не знайдено.' });
  res.json({ ok: true });
});

export default router;