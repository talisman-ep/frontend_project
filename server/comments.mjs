import { Router } from 'express';
import { db } from './db.mjs';
import { requireUser, validName, validId } from './api-common.mjs';

const router = Router();

router.get('/', (req, res) => {
  if (!validName(req.query.item)) return res.status(400).json({ error: 'Оберіть предмет.' });
  const page = Number(req.query.page || 1);
  if (!Number.isInteger(page) || page < 1 || page > 100000) return res.status(400).json({ error: 'Некоректна сторінка.' });
  const rows = db.prepare(`SELECT c.id, c.user_id, c.name, c.text, c.created_at, u.username
    FROM comments c JOIN users u ON u.id=c.user_id WHERE c.name=?
    ORDER BY c.id DESC LIMIT 11 OFFSET ?`).all(req.query.item, (page - 1) * 10);
  res.json({ items: rows.slice(0, 10), hasMore: rows.length > 10 });
});

router.post('/', requireUser, (req, res) => {
  const { name, text } = req.body || {};
  if (!validName(name) || typeof text !== 'string' || !text.trim() || text.trim().length > 1000) {
    return res.status(400).json({ error: 'Оберіть предмет і введіть 1–1000 символів.' });
  }
  const result = db.prepare('INSERT INTO comments (user_id, name, text) VALUES (?, ?, ?)').run(req.user.id, name, text.trim());
  res.status(201).json({ id: Number(result.lastInsertRowid) });
});

router.delete('/:id', requireUser, (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ error: 'Некоректний ID.' });
  const id = Number(req.params.id);
  const result = req.user.role === 'admin'
    ? db.prepare('DELETE FROM comments WHERE id=?').run(id)
    : db.prepare('DELETE FROM comments WHERE id=? AND user_id=?').run(id, req.user.id);
  if (!result.changes) return res.status(404).json({ error: 'Коментар не знайдено.' });
  res.json({ ok: true });
});

export default router;