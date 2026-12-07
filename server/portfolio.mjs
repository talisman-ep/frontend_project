import { Router } from 'express';
import { db } from './db.mjs';
import { requireUser, validId, validPosition } from './api-common.mjs';

const router = Router();
router.use(requireUser);

const insert = db.prepare(`INSERT INTO portfolio (user_id, name, quantity, buyPrice, date, note)
  VALUES (?, ?, ?, ?, ?, ?)`);
const select = db.prepare(`SELECT id, name, quantity, buyPrice, date, note
  FROM portfolio WHERE user_id = ? ORDER BY id`);

function add(userId, item) {
  return insert.run(userId, item.name, item.quantity, item.buyPrice, item.date, item.note);
}

router.get('/', (req, res) => res.json(select.all(req.user.id)));

router.post('/', (req, res) => {
  if (!validPosition(req.body)) return res.status(400).json({ error: 'Некоректні дані предмета.' });
  const result = add(req.user.id, req.body);
  res.status(201).json({ id: Number(result.lastInsertRowid) });
});

// Імпорт додає записи, а не замінює весь портфель.
router.post('/import', (req, res) => {
  const items = req.body?.items;
  if (!Array.isArray(items) || !items.length || items.length > 200 || !items.every(validPosition)) {
    return res.status(400).json({ error: 'CSV: потрібні 1–200 коректних записів.' });
  }
  db.exec('BEGIN');
  try {
    for (const item of items) add(req.user.id, item);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  res.status(201).json({ count: items.length });
});

router.put('/:id', (req, res) => {
  if (!validId(req.params.id) || !validPosition(req.body)) {
    return res.status(400).json({ error: 'Некоректні дані.' });
  }
  const item = req.body;
  const result = db.prepare(`UPDATE portfolio SET name=?, quantity=?, buyPrice=?, date=?, note=?
    WHERE id=? AND user_id=?`).run(item.name, item.quantity, item.buyPrice, item.date, item.note, Number(req.params.id), req.user.id);
  if (!result.changes) return res.status(404).json({ error: 'Предмет не знайдено.' });
  res.json({ ok: true });
});

router.delete('/:id', (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ error: 'Некоректний ID.' });
  const result = db.prepare('DELETE FROM portfolio WHERE id=? AND user_id=?').run(Number(req.params.id), req.user.id);
  if (!result.changes) return res.status(404).json({ error: 'Предмет не знайдено.' });
  res.json({ ok: true });
});

export default router;