import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, Routes, Route, NavLink, Navigate, useSearchParams } from 'react-router-dom';
import { api, getAccount } from './clientApi.js';
import { loadCatalog, findItems } from './search.js';
import { getBatchPrices, getLowestPrice, money } from './api.js';

function LoginNotice() {
  return <p className="note">Для цієї дії <a className="text-link" href="profile.html#login">увійдіть в акаунт</a>.</p>;
}
function ErrorMessage({ message }) {
  return message ? <p className="negative" role="alert">{message}</p> : null;
}
function ItemSearch({ selected, onSelect, onEditing, disabled = false }) {
  const [catalog, setCatalog] = useState([]);
  const [query, setQuery] = useState(selected || '');
  const [found, setFound] = useState([]);
  const [error, setError] = useState('');
  useEffect(() => { loadCatalog().then(setCatalog).catch(e => setError(e.message)); }, []);
  useEffect(() => { setQuery(selected || ''); setFound([]); }, [selected]);
  useEffect(() => {
    if (query === selected || query.trim().length < 2) { setFound([]); return; }
    const timer = setTimeout(() => setFound(findItems(catalog, { search: query }).slice(0, 20)), 200);
    return () => clearTimeout(timer);
  }, [query, selected, catalog]);
  return <div className="field community-search">
    <label htmlFor="community-search">Знайти предмет</label>
    <input id="community-search" type="search" value={query} onChange={e => { setQuery(e.target.value); onEditing?.(); }} disabled={disabled} autoComplete="off" placeholder="Наприклад, dragon lore" />
    {found.length > 0 && <div className="search-results">{found.map(item => <button key={item.name} className="search-option" type="button" disabled={disabled} onClick={() => { setQuery(item.name); setFound([]); onSelect(item.name); }}>{item.name}</button>)}</div>}
    {selected && <p className="note">Вибрано: {selected}</p>}
    <ErrorMessage message={error} />
  </div>;
}
function Watchlist({ user }) {
  const [params] = useSearchParams();
  const [name, setName] = useState(params.get('item') || '');
  const [selected, setSelected] = useState(Boolean(name));
  const [items, setItems] = useState([]);
  const [prices, setPrices] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function reload() {
    const list = await api('/watchlist');
    setItems(list); setPrices({});
    const next = {};
    for (let i = 0; i < list.length; i += 100) {
      const batch = await getBatchPrices(list.slice(i, i + 100).map(item => item.name));
      for (const item of list.slice(i, i + 100)) {
        const data = batch.data?.[item.name];
        next[item.name] = getLowestPrice(data?.prices || data);
      }
    }
    setPrices(next);
  }
  async function run(action) {
    setBusy(true); setError('');
    try { await action(); } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  useEffect(() => { if (user) run(reload); }, [user]);
  if (!user) return <LoginNotice />;
  return <>
    <section className="panel"><h2>Додати до списку спостереження</h2>
      <ItemSearch selected={name} disabled={busy} onEditing={() => setSelected(false)} onSelect={value => { setName(value); setSelected(true); }} />
      <button className="button" disabled={busy || !name || !selected} onClick={() => run(async () => { await api('/watchlist', 'POST', { name }); setName(''); setSelected(false); await reload(); })}>Додати</button>
      <ErrorMessage message={error} />
    </section>
    <section className="panel"><h2>Мій Watchlist</h2>
      <button className="button secondary" disabled={busy} onClick={() => run(reload)}>Оновити ціни</button>
      {busy && <p className="note">Завантаження...</p>}
      <div className="table-scroll"><table><thead><tr><th>Предмет</th><th>Ціна</th><th>Дія</th></tr></thead><tbody>
        {items.map(item => <tr key={item.id}><th scope="row"><a href={'item.html?item=' + encodeURIComponent(item.name)}>{item.name}</a></th><td>{Number.isFinite(prices[item.name]) ? money(prices[item.name]) : '—'}</td><td><button className="button secondary" disabled={busy} onClick={() => run(async () => { await api('/watchlist/' + item.id, 'DELETE'); await reload(); })}>Видалити</button></td></tr>)}
        {!items.length && <tr><td colSpan="3">Список порожній.</td></tr>}
      </tbody></table></div>
    </section>
  </>;
}
function Comments({ user }) {
  const [params, setParams] = useSearchParams();
  const name = params.get('item') || '';
  const [items, setItems] = useState([]);
  const [text, setText] = useState('');
  const [page, setPage] = useState(1);
  const [more, setMore] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function read(number = 1, append = false) {
    if (!name) return;
    const result = await api('/comments?' + new URLSearchParams({ item: name, page: number }));
    setItems(previous => append ? [...previous, ...result.items] : result.items);
    setPage(number); setMore(result.hasMore);
  }
  async function run(action) {
    setBusy(true); setError('');
    try { await action(); } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  useEffect(() => { setItems([]); setMore(false); setText(''); if (name) run(() => read()); }, [name]);
  return <section className="panel"><h2>Коментарі до предметів</h2>
    <ItemSearch selected={name} disabled={busy} onSelect={value => setParams({ item: value })} />
    {name && <><h3>{name}</h3>
      {user ? <form onSubmit={e => { e.preventDefault(); run(async () => { await api('/comments', 'POST', { name, text }); setText(''); await read(); }); }}>
        <div className="field"><label htmlFor="comment-text">Ваш коментар</label><textarea id="comment-text" value={text} onChange={e => setText(e.target.value)} required maxLength={1000} rows={3} /></div>
        <button className="button" disabled={busy || !text.trim()}>Опублікувати</button>
      </form> : <LoginNotice />}
      {items.map(item => <article className="comment-entry" key={item.id}><strong>{item.username}</strong><p className="note">{item.created_at} UTC</p><p>{item.text}</p>
        {(user?.id === item.user_id || user?.role === 'admin') && <button className="button secondary" disabled={busy} onClick={() => run(async () => { await api('/comments/' + item.id, 'DELETE'); await read(); })}>Видалити</button>}
      </article>)}
      {!busy && !items.length && <p className="note">Коментарів поки немає.</p>}
      {more && <button className="button secondary" disabled={busy} onClick={() => run(() => read(page + 1, true))}>Завантажити ще</button>}
    </>}
    {busy && <p className="note">Завантаження...</p>}
    <ErrorMessage message={error} />
  </section>;
}
function Admin({ user }) {
  const [users, setUsers] = useState([]);
  const [comments, setComments] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function reload() { setUsers(await api('/admin/users')); setComments(await api('/admin/comments')); }
  async function run(action) { setBusy(true); setError(''); try { await action(); } catch (e) { setError(e.message); } finally { setBusy(false); } }
  useEffect(() => { if (user?.role === 'admin') run(reload); }, [user]);
  if (user?.role !== 'admin') return <p>Доступ лише для адміністратора.</p>;
  return <><ErrorMessage message={error} /><section className="panel"><h2>Користувачі</h2>
    <div className="table-scroll"><table><thead><tr><th>ID</th><th>Ім’я</th><th>Email</th><th>Роль</th><th>Дія</th></tr></thead><tbody>
      {users.map(item => <tr key={item.id}><td>{item.id}</td><td>{item.username}</td><td>{item.email}</td><td>{item.role}</td><td>{item.role === 'user' && <button className="button secondary" disabled={busy} onClick={() => { if (confirm('Видалити акаунт і його дані?')) run(async () => { await api('/admin/users/' + item.id, 'DELETE'); await reload(); }); }}>Видалити</button>}</td></tr>)}
    </tbody></table></div></section>
    <section className="panel"><h2>Модерація коментарів</h2>
      {comments.map(item => <article className="comment-entry" key={item.id}><strong>{item.username} — {item.name}</strong><p>{item.text}</p><button className="button secondary" disabled={busy} onClick={() => run(async () => { await api('/comments/' + item.id, 'DELETE'); await reload(); })}>Видалити</button></article>)}
      {!comments.length && <p className="note">Коментарів немає.</p>}
    </section></>;
}
function App() {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { getAccount().then(setUser).catch(e => setError(e.message)).finally(() => setReady(true)); }, []);
  if (!ready) return <p>Завантаження...</p>;
  if (error) return <ErrorMessage message={error} />;
  return <HashRouter><section className="page-intro"><h1>Спільнота та список спостереження</h1></section>
    <nav className="community-nav" aria-label="Розділи спільноти">
      <NavLink className="button secondary" to="/watchlist">Watchlist</NavLink>
      <NavLink className="button secondary" to="/comments">Коментарі</NavLink>
      {user?.role === 'admin' && <NavLink className="button secondary" to="/admin">Адмінпанель</NavLink>}
    </nav>
    <Routes><Route path="/watchlist" element={<Watchlist user={user} />} /><Route path="/comments" element={<Comments user={user} />} /><Route path="/admin" element={<Admin user={user} />} /><Route path="*" element={<Navigate to="/watchlist" replace />} /></Routes>
  </HashRouter>;
}

createRoot(document.getElementById('community-root')).render(<App />);