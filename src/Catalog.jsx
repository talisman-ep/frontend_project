import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { getBatchPrices, getLowestPrice, money } from './api.js';
import { loadCatalog } from './search.js';
import { api, getAccount } from './clientApi.js';
import { emptyFilters, types, rarityColors, rarityOf, rarityLabel, versionOf, filterItems, visiblePrices } from './catalogFilters.js';
import categoryImage from '../images/categories.svg';

const PAGE_SIZE = 24;
const exteriors = ['Factory New', 'Minimal Wear', 'Field-Tested', 'Well-Worn', 'Battle-Scarred'];
const versions = { normal: 'Звичайна', stattrak: 'StatTrak™', souvenir: 'Souvenir', 'no-stattrak': 'Без StatTrak™ (усі інші)' };
const categories = [
  { type: 'weapon', name: 'AK-47 | Redline (Field-Tested)', symbol: '01' },
  { type: 'knife', name: '★ Butterfly Knife | Fade (Factory New)', symbol: '02' },
  { type: 'gloves', name: '★ Sport Gloves | Vice (Field-Tested)', symbol: '03' },
  { type: 'case', name: 'Revolution Case', symbol: '04' }
];
const labels = { type: 'Тип', weapon: 'Зброя', exterior: 'Якість', rarity: 'Рідкість', version: 'Версія', min: 'Від', max: 'До' };
const initialQuery = new URLSearchParams(location.search).get('q') || '';

function Picture({ src, alt }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  return src && !failed ? <img src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} /> : <span className="image-fallback" aria-label="Зображення недоступне">◇</span>;
}

function SkinCard({ item, saved, onWatch, pending }) {
  const rarity = rarityOf(item);
  const version = versionOf(item);
  const title = item.exterior && item.name.endsWith(` (${item.exterior})`) ? item.name.slice(0, -item.exterior.length - 3) : item.name;
  const link = 'item.html?item=' + encodeURIComponent(item.name);
  return <article className="explorer-card" style={{ '--rarity': rarityColors[rarity] || '#657184' }}>
    <div className="card-top">
      <span className="rarity-name">{rarityLabel(rarity)}</span>
      <button type="button" className={'watch-star' + (saved ? ' is-saved' : '')} aria-label={saved ? 'Видалити зі списку спостереження: ' + item.name : 'Додати до списку спостереження: ' + item.name} aria-pressed={saved} disabled={pending} onClick={() => onWatch(item.name)}>{saved ? '★' : '☆'}</button>
    </div>
    <a className="explorer-image" href={link}><Picture src={item.image} alt={item.name}/></a>
    <div className="card-description">
      {version !== 'normal' && <span className={'item-version ' + version}>{versions[version]}</span>}
      <h3><a href={link}>{title}</a></h3>
      <p className="condition">{item.exterior || types[item.type] || 'Предмет'}</p>
    </div>
    <div className="card-bottom"><div><small>Найнижча ціна</small><strong>{item.price == null ? 'Немає ціни' : money(item.price)}</strong></div><a href={link} aria-label={'Детальніше: ' + item.name}>↗</a></div>
  </article>;
}

function SelectField({ label, value, onChange, children }) {
  return <label className="explorer-field"><span>{label}</span><select value={value} onChange={e => onChange(e.target.value)}>{children}</select></label>;
}

function FilterPanel({ dialog, draft, setDraft, apply, rarities, weapons, reset, error }) {
  const change = (key, value) => setDraft(old => ({ ...old, [key]: value, ...(key === 'type' ? { weapon: '' } : {}) }));
  return <dialog ref={dialog} className="filter-drawer" aria-labelledby="filter-title" onClick={e => { if (e.target === dialog.current) { const r = dialog.current.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.current.close(); } }}>
    <form className="drawer-form" onSubmit={e => { e.preventDefault(); apply(); }}>
      <div className="drawer-header"><div><p className="eyebrow">MARKET FILTERS</p><h2 id="filter-title">Фільтри</h2></div><button type="button" className="icon-button" aria-label="Закрити фільтри" onClick={() => dialog.current.close()}>×</button></div>
      <div className="drawer-content">
        <SelectField label="Тип предмета" value={draft.type} onChange={v => change('type',v)}><option value="">Усі предмети</option>{Object.entries(types).map(([k,v]) => <option key={k} value={k}>{v}</option>)}</SelectField>
        <label className="explorer-field"><span>Назва зброї</span><input list="weapon-list" value={draft.weapon} placeholder="Наприклад, AK-47" onChange={e => change('weapon',e.target.value)} /><datalist id="weapon-list">{weapons.map(w => <option key={w} value={w}/>)}</datalist></label>
        <fieldset className="rarity-options"><legend>Рідкість</legend>
          <label><input type="radio" name="rarity" checked={!draft.rarity} onChange={() => change('rarity','')}/> Будь-яка</label>
          {rarities.map(r => <label key={r}><input type="radio" name="rarity" checked={draft.rarity === r} onChange={() => change('rarity',r)}/><span className="rarity-dot" style={{background:rarityColors[r] || '#657184'}}/>{rarityLabel(r)}</label>)}
        </fieldset>
        <SelectField label="Якість предмета" value={draft.exterior} onChange={v => change('exterior',v)}><option value="">Будь-яка якість</option>{exteriors.map(e => <option key={e}>{e}</option>)}</SelectField>
        <SelectField label="Версія предмета" value={draft.version} onChange={v => change('version',v)}><option value="">Усі версії</option>{Object.entries(versions).map(([k,v]) => <option key={k} value={k}>{v}</option>)}</SelectField>
        <fieldset className="price-range"><legend>Ціна, USD</legend><div><label><span>Від</span><input type="number" min="0" step="0.01" value={draft.min} onChange={e => change('min',e.target.value)} placeholder="0"/></label><label><span>До</span><input type="number" min="0" step="0.01" value={draft.max} onChange={e => change('max',e.target.value)} placeholder="Без межі"/></label></div><p className="note">Ціна фільтрується серед уже завантажених предметів.</p></fieldset>
        {error && <p className="negative" role="alert">{error}</p>}
        <details className="quick-map"><summary>Швидкий вибір зброї</summary><img src={categoryImage} width="288" height="108" alt="Гвинтівки, снайперські гвинтівки та пістолети" useMap="#category-map"/><map name="category-map" id="category-map">{['AK-47','AWP','USP-S'].map((w,i) => <area key={w} shape="rect" coords={`${i*96},0,${i*96+95},107`} href="#catalog-root" alt={w} onClick={e => {e.preventDefault();setDraft(old=>({...old,type:'weapon',weapon:w}));}}/>)}</map><p className="note">{['AK-47','AWP','USP-S'].map(w => <button type="button" className="map-button" key={w} onClick={() => setDraft(old=>({...old,type:'weapon',weapon:w}))}>{w}</button>)}</p></details>
      </div>
      <div className="drawer-footer"><button className="button secondary" type="button" onClick={reset}>Скинути</button><button className="button" type="submit">Застосувати</button></div>
    </form>
  </dialog>;
}

function Catalog() {
  const [index, setIndex] = useState(null);
  const [indexError, setIndexError] = useState('');
  const [search, setSearch] = useState(initialQuery);
  const [query, setQuery] = useState(initialQuery);
  const [filters, setFilters] = useState({...emptyFilters});
  const [draft, setDraft] = useState({...emptyFilters});
  const [filterError, setFilterError] = useState('');
  const [sort, setSort] = useState('default');
  const [layout, setLayout] = useState('grid');
  const [loaded, setLoaded] = useState([]);
  const [loading, setLoading] = useState(false);
  const [autoPaused, setAutoPaused] = useState(false);
  const autoAvailable = 'IntersectionObserver' in window;
  const [error, setError] = useState('');
  const [images, setImages] = useState({});
  const [account, setAccount] = useState(null);
  const [accountReady, setAccountReady] = useState(false);
  const [saved, setSaved] = useState({});
  const [watchPending, setWatchPending] = useState(false);
  const [notice, setNotice] = useState('');
  const dialog = useRef(null);
  const sentinel = useRef(null);
  const state = useRef({ generation: 0, busy: false, offset: 0, matches: [] });
  const watchLock = useRef(false);

  useEffect(() => {
    let active = true;
    loadCatalog().then(items => { if(active) setIndex(items); }).catch(e => { if(active) setIndexError(e.message); });
    getBatchPrices(categories.map(c=>c.name)).then(result => { if(active) setImages(result.data || {}); }).catch(()=>{});
    (async () => {
      try {
        const user = await getAccount();
        if (!active) return;
        if (user) {
          const rows = await api('/watchlist');
          if (!active) return;
          setSaved(Object.fromEntries(rows.map(row => [row.name,row.id])));
        }
        setAccount(user);
        setAccountReady(true);
      } catch(e) { if(active) setNotice('Не вдалося отримати список спостереження: '+e.message); }
    })();
    return () => { active = false; };
  }, []);

  const rarities = useMemo(() => [...new Set((index || []).map(item => rarityOf(item) || '?'))].sort(), [index]);
  const weapons = useMemo(() => [...new Set((index || []).map(item=>item.weapon).filter(Boolean))].sort(), [index]);
  const matches = useMemo(() => {
    if (!index) return [];
    const results = filterItems(index, query, filters);
    if (sort === 'name-up') return [...results].sort((a,b)=>a.name.localeCompare(b.name));
    if (sort === 'name-down') return [...results].sort((a,b)=>b.name.localeCompare(a.name));
    return results;
  }, [index, query, filters.type, filters.weapon, filters.exterior, filters.rarity, filters.version, sort.startsWith('name-') ? sort : 'default']);
  const visible = useMemo(() => visiblePrices(loaded, filters, sort), [loaded, filters, sort]);
  const priceActive = filters.min !== '' || filters.max !== '' || sort.startsWith('price-');
  const chips = Object.entries(filters).filter(([,value]) => value !== '');
  const hasMore = loaded.length < matches.length;

  async function loadMore() {
    const current = state.current;
    if (current.busy || current.offset >= current.matches.length) return;
    current.busy = true;
    setLoading(true);
    setError('');
    const batch = current.matches.slice(current.offset, current.offset + PAGE_SIZE);
    try {
      const response = await getBatchPrices(batch.map(item=>item.name));
      if (!response.data || typeof response.data !== 'object' || Array.isArray(response.data)) throw new Error('Некоректна відповідь OpenSkin.');
      const rows = batch.map(item => {
        const data = response.data[item.name];
        return {...item, image: data?.icon_url || '', price: getLowestPrice(data?.prices || data)};
      });
      if (state.current !== current) return;
      current.offset += batch.length;
      setLoaded(old => [...old, ...rows]);
    } catch(e) { if(state.current === current) setError(e.message); }
    finally { if(state.current === current) { current.busy = false; setLoading(false); } }
  }

  useEffect(() => {
    state.current = { generation: state.current.generation + 1, busy: false, offset: 0, matches };
    setLoaded([]); setError(''); setLoading(false); setAutoPaused(false);
    if (matches.length) loadMore();
    return () => { state.current = {generation: state.current.generation + 1, busy: false, offset: 0, matches: []}; };
  }, [matches]);

  useEffect(() => {
    if (!sentinel.current || !hasMore || loading || error || autoPaused || !autoAvailable || !loaded.length) return;
    let near = false;
    let timer;
    function schedule() {
      clearTimeout(timer);
      if (!near || document.hidden) return;
      // Після кожної порції перевіряємо, чи кінець списку досі поруч.
      // За цінового фільтра робимо довшу паузу між запитами.
      timer = setTimeout(() => {
        if (near && !document.hidden) loadMore();
      }, priceActive ? 1200 : 300);
    }
    const observer = new IntersectionObserver(entries => {
      near = entries.some(entry => entry.isIntersecting);
      schedule();
    }, { rootMargin: '250px 0px' });
    observer.observe(sentinel.current);
    document.addEventListener('visibilitychange', schedule);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
      document.removeEventListener('visibilitychange', schedule);
    };
  }, [loaded.length, matches, loading, error, priceActive, hasMore, autoPaused, autoAvailable]);

  function changeCategory(type) {
    setFilters(old => ({...old, type: old.type === type ? '' : type, weapon: ''}));
  }
  function openFilters() { setDraft({...filters}); setFilterError(''); dialog.current.showModal(); }
  function applyFilters() {
    if (draft.min !== '' && draft.max !== '' && Number(draft.min) > Number(draft.max)) { setFilterError('Мінімальна ціна не може перевищувати максимальну.'); return; }
    setFilters({...draft}); setQuery(search.trim()); setAutoPaused(false); dialog.current.close();
  }
  function clearAll() { setFilters({...emptyFilters}); setDraft({...emptyFilters}); setSearch(''); setQuery(''); setSort('default'); }
  function chipLabel(key,value) {
    if (key === 'rarity') return rarityLabel(value);
    if (key === 'version') return versions[value];
    if (key === 'type') return types[value] || value;
    if (key === 'min' || key === 'max') return '$' + value;
    return value;
  }
  async function toggleWatch(name) {
    if (!accountReady) { setNotice('Не вдалося визначити стан авторизації. Оновіть сторінку.'); return; }
    if (!account) { setNotice('Увійдіть в акаунт, щоб додавати предмети до Watchlist.'); return; }
    if (watchLock.current) return;
    watchLock.current = true; setWatchPending(true); setNotice('');
    try {
      if (Object.hasOwn(saved,name)) {
        await api('/watchlist/'+saved[name], 'DELETE');
        setSaved(old=>{const next={...old}; delete next[name]; return next;});
        setNotice('Предмет видалено зі списку спостереження.');
      } else {
        const result = await api('/watchlist','POST',{name});
        setSaved(old=>({...old,[name]:result.id}));
        setNotice('Предмет додано до списку спостереження.');
      }
    } catch(e) { setNotice(e.message); }
    finally {watchLock.current=false;setWatchPending(false);}
  }

  return <div className="explorer">
    <div className="explorer-heading"><div><p className="eyebrow">COUNTER-STRIKE 2 / MARKET EXPLORER</p><h1>Досліджуй <span>ринок CS2.</span></h1><p className="muted">Знаходь предмети та порівнюй ціни на різних майданчиках.</p></div><a href="community.html#/watchlist" className="text-link">☆ Мій Watchlist →</a></div>
    <div className="explorer-categories" aria-label="Швидкі категорії">{categories.map(c => <button key={c.type} type="button" className={'explorer-category'+(filters.type===c.type?' active':'')} aria-pressed={filters.type===c.type} disabled={loading} onClick={()=>changeCategory(c.type)}><span className="category-number">{c.symbol} /</span><span className="category-picture"><Picture src={images[c.name]?.icon_url} alt=""/></span><span className="category-label">{types[c.type]} <span>↗</span></span></button>)}</div>
    <form className="explorer-search" onSubmit={e=>{e.preventDefault();if (!loading) setQuery(search.trim());}}><label className="sr-only" htmlFor="explorer-query">Назва предмета</label><div className="query-box"><span aria-hidden="true">⌕</span><input id="explorer-query" type="search" placeholder="AK-47, Dragon Lore, Asiimov..." value={search} onChange={e=>setSearch(e.target.value)}/><button type="submit" className="button" disabled={loading}>Знайти</button></div><button type="button" className="button filter-button" disabled={loading} onClick={openFilters}>☷ Фільтри {chips.length ? `(${chips.length})` : ''}</button></form>
    <div className="active-filters">{query && <button type="button" disabled={loading} onClick={()=>{setQuery('');setSearch('');}}>Пошук: {query} ×</button>}{chips.map(([key,value])=><button type="button" key={key} disabled={loading} onClick={()=>setFilters(old=>({...old,[key]:''}))}>{labels[key]}: {chipLabel(key,value)} ×</button>)}{(chips.length>0 || query) && <button type="button" className="clear-filters" disabled={loading} onClick={clearAll}>Очистити все</button>}</div>
    <div className="explorer-toolbar"><div><h2>Предмети</h2><p className="note" role="status">{index ? `Знайдено: ${matches.length.toLocaleString('uk-UA')} · Завантажено: ${loaded.length} · Показано: ${visible.length}` : 'Завантаження індексу...'}</p></div><div className="view-controls"><label className="sr-only" htmlFor="catalog-sort">Сортування</label><select id="catalog-sort" disabled={loading} value={sort} onChange={e=>setSort(e.target.value)}><option value="default">За відповідністю</option><option value="name-up">Назва: A–Z</option><option value="name-down">Назва: Z–A</option><option value="price-up">Ціна: від дешевих*</option><option value="price-down">Ціна: від дорогих*</option></select><button type="button" className={'icon-button '+(layout==='grid'?'active':'')} aria-label="Сітка" aria-pressed={layout==='grid'} onClick={()=>setLayout('grid')}>▦</button><button type="button" className={'icon-button '+(layout==='list'?'active':'')} aria-label="Список" aria-pressed={layout==='list'} onClick={()=>setLayout('list')}>☰</button></div></div>
    {priceActive && <p className="note price-note">* Ціна та сортування діють серед завантажених предметів. Наступні порції перевіряються автоматично під час прокручування.</p>}
    {notice && <p className="watch-notice" role="status">{notice} {!account && <a className="text-link" href="profile.html">Профіль →</a>}</p>}
    {indexError && <p className="negative" role="alert">{indexError} <button className="button secondary" onClick={()=>location.reload()}>Повторити</button></p>}
    {index && !matches.length && <div className="empty-state">Предметів не знайдено. <button className="button secondary" onClick={clearAll}>Скинути фільтри</button></div>}
    <div className={'explorer-grid '+(layout==='list'?'list-view':'')}>{visible.map(item=><SkinCard key={item.name} item={item} saved={Object.hasOwn(saved,item.name)} pending={watchPending} onWatch={toggleWatch}/>)}</div>
    {index && loaded.length>0 && !visible.length && <div className="empty-state">{hasMore ? 'Поки немає відповідних цін. Ще не всі предмети перевірено.' : 'Предметів із відповідними доступними цінами не знайдено.'}</div>}
    {error && <p className="negative" role="alert">{error}</p>}
    <div className="explorer-more" ref={sentinel}>
      {loading ? <span role="status" className="loading-text">Завантаження цін...</span>
        : error && hasMore ? <button type="button" className="button secondary" onClick={loadMore}>Повторити запит</button>
        : hasMore && !autoAvailable ? <button type="button" className="button secondary" onClick={loadMore}>Завантажити ще</button>
        : hasMore ? <span className="note" role="status">{autoPaused ? 'Автозавантаження призупинено.' : 'Наступні предмети підвантажуються автоматично.'}</span>
        : loaded.length>0 ? <span className="note">Усі знайдені предмети завантажено.</span> : null}
      {hasMore && autoAvailable && !error && <button type="button" className="auto-toggle" onClick={()=>setAutoPaused(old=>!old)}>{autoPaused ? 'Продовжити' : 'Пауза'}</button>}
    </div>
    <p className="note">Джерело цін: OpenSkin API. Вартість у USD, без комісій. Рідкість залежить від доступних метаданих.</p>
    <FilterPanel dialog={dialog} draft={draft} setDraft={setDraft} apply={applyFilters} rarities={rarities} weapons={weapons} reset={()=>{setDraft({...emptyFilters});setFilterError('');}} error={filterError}/>
  </div>;
}

createRoot(document.getElementById('catalog-root')).render(<Catalog/>);
