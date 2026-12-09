import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, Routes, Route, NavLink, Navigate, useSearchParams, useLocation } from 'react-router-dom';
import { api, getAccount } from './clientApi.js';
import { loadCatalog, findItems } from './search.js';
import { getBatchPrices, getLowestPrice, money } from './api.js';

function LoginNotice() {
  return <div className="empty-state"><p>Увійди в акаунт, щоб скористатися цією можливістю.</p><a className="button" href="profile.html#login">Увійти →</a></div>;
}
function ErrorMessage({ message }) {
  return message ? <p className="negative" role="alert">{message}</p> : null;
}
function ItemSearch({ selected, onSelect, onEditing, disabled = false }) {
  const [catalog, setCatalog] = useState([]);
  const [query, setQuery] = useState(selected || '');
  const [found, setFound] = useState([]);
  const [confirmed, setConfirmed] = useState(Boolean(selected));
  const [error, setError] = useState('');
  useEffect(() => { loadCatalog().then(setCatalog).catch(e => setError(e.message)); }, []);
  useEffect(() => { setQuery(selected || ''); setFound([]); setConfirmed(Boolean(selected)); }, [selected]);
  useEffect(() => {
    if (confirmed || query.trim().length < 2) { setFound([]); return; }
    const timer = setTimeout(() => setFound(findItems(catalog, { search: query }).slice(0, 20)), 200);
    return () => clearTimeout(timer);
  }, [query, confirmed, catalog]);
  return <div className="field community-search">
    <label htmlFor="community-search">Знайти предмет</label>
    <input id="community-search" type="search" value={query} onChange={e => { setQuery(e.target.value); setConfirmed(false); setFound([]); onEditing?.(); }} disabled={disabled} autoComplete="off" placeholder="Наприклад, dragon lore" />
    {found.length > 0 && <div className="search-results">{found.map(item => <button key={item.name} className="search-option" type="button" disabled={disabled} onClick={() => { setQuery(item.name); setFound([]); setConfirmed(true); onSelect(item.name); }}>{item.name}</button>)}</div>}
    {confirmed && selected && <p className="note">Вибрано: {selected}</p>}
    <ErrorMessage message={error} />
  </div>;
}
function Watchlist({ user }) {
  const [params] = useSearchParams();
  const [name, setName] = useState(params.get('item') || '');
  const [selected, setSelected] = useState(Boolean(name));
  const [items, setItems] = useState([]);
  const [prices, setPrices] = useState({});
  const [filter, setFilter] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function reload() {
    const list = await api('/watchlist');
    setItems(list);
    const next = {};
    for (let i = 0; i < list.length; i += 100) {
      const batch = await getBatchPrices(list.slice(i, i + 100).map(item => item.name));
      for (const item of list.slice(i, i + 100)) {
        const data = batch.data?.[item.name];
        next[item.name] = { price: getLowestPrice(data?.prices || data), image: data?.icon_url || '' };
      }
      setPrices({ ...next });
    }
    setPrices(next);
  }
  async function run(action) {
    setBusy(true); setError('');
    try { await action(); } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  useEffect(() => { if (user) run(reload); }, [user]);
  if (!user) return <LoginNotice />;
  const visible = items.filter(item => item.name.toLowerCase().includes(filter.trim().toLowerCase()));
  return <>
    <section className="panel"><div className="community-toolbar"><h2>Додати предмет</h2><span className="note">Пошук по всьому каталогу</span></div>
      <div className="community-add">
        <ItemSearch selected={name} disabled={busy} onEditing={() => setSelected(false)} onSelect={value => { setName(value); setSelected(true); }} />
        <button className="button" disabled={busy || !name || !selected} onClick={() => run(async () => { await api('/watchlist', 'POST', { name }); setName(''); setSelected(false); await reload(); })}>+ Додати</button>
      </div>
      <ErrorMessage message={error} />
    </section>
    <section className="panel"><div className="community-toolbar"><div><h2>Обрані предмети</h2><p className="note">У списку: {items.length}</p></div>
      <button className="button secondary" disabled={busy} onClick={() => run(reload)}>↻ Оновити ціни</button></div>
      <div className="field"><label htmlFor="watch-filter">Пошук у Watchlist</label><input id="watch-filter" type="search" value={filter} onChange={e => setFilter(e.target.value)} placeholder="Назва предмета..." /></div>
      {busy && <p className="note" role="status">Завантаження...</p>}
      <div className="watch-grid">{visible.map(item => {
        const data = prices[item.name];
        const url = 'item.html?item=' + encodeURIComponent(item.name);
        const match = item.name.match(/^(.*) \((Factory New|Minimal Wear|Field-Tested|Well-Worn|Battle-Scarred)\)$/);
        return <article className="watch-card" key={item.id}>
          <a className="watch-image" href={url}>{data?.image ? <img src={data.image} alt={item.name} loading="lazy" onError={e => { e.currentTarget.hidden = true; }} /> : <span className="note">Зображення недоступне</span>}</a>
          <h3><a href={url}>{match ? match[1] : item.name}</a></h3>
          {match && <span className="note">{match[2]}</span>}
          <span className="note">Найнижча доступна ціна</span>
          <p className="watch-price">{Number.isFinite(data?.price) ? money(data.price) : '—'}</p>
          <div className="watch-actions"><a className="text-link" href={url}>Детальніше →</a><button className="button secondary" disabled={busy} onClick={() => run(async () => { await api('/watchlist/' + item.id, 'DELETE'); await reload(); })}>Видалити</button></div>
        </article>;
      })}</div>
      {!busy && !visible.length && <div className="empty-state">{items.length ? 'Предметів за запитом не знайдено.' : 'Список порожній. Додай предмет або обери зірочку в каталозі.'}</div>}
      <p className="note">Ціни OpenSkin у USD, без урахування комісій.</p>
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
      {items.map(item => <article className="comment-entry" key={item.id}><div className="comment-head"><span className="comment-avatar" aria-hidden="true">{item.username.slice(0, 1).toUpperCase()}</span><div><strong>{item.username}</strong><p className="note">{item.created_at} UTC</p></div></div><p>{item.text}</p>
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
  if (user?.role !== 'admin') return <div className="empty-state">Доступ лише для адміністратора.</div>;
  return <><ErrorMessage message={error} />
    <div className="admin-stats">{[{ label: 'Користувачів', value: users.length }, { label: 'Адміністраторів', value: users.filter(item => item.role === 'admin').length }, { label: 'Останніх коментарів (до 100)', value: comments.length }].map(stat => <article className="panel" key={stat.label}><p className="note">{stat.label}</p><strong>{stat.value}</strong></article>)}</div>
    <section className="panel"><div className="community-toolbar"><h2>Користувачі</h2><button className="button secondary" disabled={busy} onClick={() => run(reload)}>↻ Оновити</button></div>
    <div className="table-scroll"><table><thead><tr><th>ID</th><th>Ім’я</th><th>Email</th><th>Роль</th><th>Дія</th></tr></thead><tbody>
      {users.map(item => <tr key={item.id}><td>{item.id}</td><td>{item.username}</td><td>{item.email}</td><td><span className="role-tag">{item.role === 'admin' ? 'Адміністратор' : 'Користувач'}</span></td><td>{item.role === 'user' && <button className="button secondary" disabled={busy} onClick={() => { if (confirm('Видалити акаунт і його дані?')) run(async () => { await api('/admin/users/' + item.id, 'DELETE'); await reload(); }); }}>Видалити</button>}</td></tr>)}
    </tbody></table></div></section>
    <section className="panel"><h2>Модерація коментарів</h2>
      {comments.map(item => <article className="comment-entry" key={item.id}><div className="comment-head"><span className="comment-avatar" aria-hidden="true">{item.username.slice(0, 1).toUpperCase()}</span><div><strong>{item.username}</strong><p className="note">{item.created_at} UTC · <a href={'item.html?item=' + encodeURIComponent(item.name)}>{item.name}</a></p></div></div><p>{item.text}</p><button className="button secondary" disabled={busy} onClick={() => { if (confirm('Видалити коментар?')) run(async () => { await api('/comments/' + item.id, 'DELETE'); await reload(); }); }}>Видалити</button></article>)}
      {!comments.length && <p className="note">Коментарів немає.</p>}
    </section></>;
}
function CommunityHeading() {
  const { pathname } = useLocation();
  const [first, second, description, eyebrow] = pathname === '/admin'
    ? ['Панель ', 'адміністратора.', 'Керуй користувачами та модеруй коментарі.', 'ADMINISTRATION']
    : pathname === '/comments'
      ? ['Обговорення ', 'предметів.', 'Знайди предмет і поділися своєю думкою.', 'COMMUNITY']
      : ['Твій ', 'Watchlist.', 'Відстежуй ціни предметів, які тебе цікавлять.', 'MARKET WATCHLIST'];
  return <section className="account-intro"><p className="eyebrow">COUNTER-STRIKE 2 / {eyebrow}</p><h1>{first}<span>{second}</span></h1><p className="muted">{description}</p></section>;
}
function App() {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { getAccount().then(setUser).catch(e => setError(e.message)).finally(() => setReady(true)); }, []);
  if (!ready) return <p role="status">Завантаження...</p>;
  if (error) return <ErrorMessage message={error} />;
  return <HashRouter><CommunityHeading />
    <nav className="community-nav" aria-label="Розділи спільноти">
      <NavLink to="/watchlist">☆ Watchlist</NavLink>
      <NavLink to="/comments">Коментарі</NavLink>
      {user?.role === 'admin' && <NavLink to="/admin">Адмінпанель</NavLink>}
    </nav>
    <Routes><Route path="/watchlist" element={<Watchlist user={user} />} /><Route path="/comments" element={<Comments user={user} />} /><Route path="/admin" element={<Admin user={user} />} /><Route path="*" element={<Navigate to="/watchlist" replace />} /></Routes>
  </HashRouter>;
}

createRoot(document.getElementById('community-root')).render(<App />);
