import { Router } from 'express';
import { db } from './db.mjs';
import { requireUser, validName, validId } from './api-common.mjs';

const router = Router();
router.use(requireUser);

router.get('/', (req, res) => {
  res.json(db.prepare('SELECT id, name FROM watchlist WHERE user_id=? ORDER BY id DESC').all(req.user.id));
});

router.post('/', (req, res) => {
  const name = req.body?.name;
  if (!validName(name)) return res.status(400).json({ error: 'Предмет не знайдено в каталозі.' });
  const result = db.prepare('INSERT OR IGNORE INTO watchlist (user_id, name) VALUES (?, ?)').run(req.user.id, name);
  if (!result.changes) return res.status(409).json({ error: 'Предмет уже у списку.' });
  res.status(201).json({ id: Number(result.lastInsertRowid) });
});

router.delete('/:id', (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ error: 'Некоректний ID.' });
  const result = db.prepare('DELETE FROM watchlist WHERE id=? AND user_id=?').run(Number(req.params.id), req.user.id);
  if (!result.changes) return res.status(404).json({ error: 'Предмет не знайдено.' });
  res.json({ ok: true });
});

export default router;