import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createClient } from '@supabase/supabase-js';
import { DndContext, DragEndEvent, MouseSensor, TouchSensor, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Crown, GripVertical, Medal, Moon, Plus, Search, Sun, MoreHorizontal, X, Wifi, WifiOff, TriangleAlert } from 'lucide-react';
import './style.css';
import './redesign.css';
import './board.css';

type Person = { id: string; name: string; position: number };
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const db = url && key ? createClient(url, key) : null;
const request = async (data: object) => {
  const response = await fetch('/.netlify/functions/ranking', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Something went wrong');
};

function RankCard({ person, rank, onRemove, onMove }: { person: Person; rank: number; onRemove: (p: Person) => void; onMove: (p: Person, rank: number) => void }) {
  const [menu, setMenu] = useState(false);
  const [moving, setMoving] = useState(false);
  const [target, setTarget] = useState(String(rank));
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: person.id });
  return <div ref={setNodeRef} className={`rank-card ${isDragging ? 'dragging' : ''}`} style={{ transform: CSS.Transform.toString(transform), transition }}>
    <span className="rank-number">{String(rank).padStart(2, '0')}</span>
    <span className="rank-name">{person.name}</span>
    <button className="icon-button drag-handle" aria-label={`Drag ${person.name}`} {...attributes} {...listeners}><GripVertical size={18}/></button>
    <div className="menu-wrap"><button className="icon-button" aria-label={`Options for ${person.name}`} onClick={() => setMenu(!menu)}><MoreHorizontal size={20}/></button>{menu && <div className="menu"><button onClick={() => { setMoving(true); setMenu(false); }}>Move to rank</button><button className="danger" onClick={() => { onRemove(person); setMenu(false); }}>Remove name</button></div>}</div>
    {moving && <form className="move-form" onSubmit={e => { e.preventDefault(); onMove(person, Number(target)); setMoving(false); }}><label>Move to rank <input type="number" min="1" value={target} onChange={e => setTarget(e.target.value)}/></label><button type="submit">Move</button><button type="button" onClick={() => setMoving(false)}><X size={16}/></button></form>}
  </div>;
}

function App({ onLeave }: { onLeave: () => void }) {
  const [accepted, setAccepted] = useState(false);
  const [people, setPeople] = useState<Person[]>([]);
  const [loading, setLoading] = useState(true);
  const [online, setOnline] = useState(false);
  const [dark, setDark] = useState(localStorage.getItem('el-ranko-theme') !== 'light');
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [remove, setRemove] = useState<Person | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }));
  useEffect(() => { document.documentElement.dataset.theme = dark ? 'dark' : 'light'; localStorage.setItem('el-ranko-theme', dark ? 'dark' : 'light'); }, [dark]);
  useEffect(() => {
    if (!db) { setLoading(false); setError('Connect Supabase to load the shared ranking.'); return; }
    let live = true;
    const load = async () => { const { data, error } = await db.from('ranking').select('id,name,position').order('position'); if (!live) return; if (error) { setError(error.message); setOnline(false); } else { setPeople(data || []); setError(''); setOnline(true); } setLoading(false); };
    load();
    const channel = db.channel('ranking-live').on('postgres_changes', { event: '*', schema: 'public', table: 'ranking' }, load).subscribe(status => { setOnline(status === 'SUBSCRIBED'); if (status === 'SUBSCRIBED') load(); });
    const onFocus = () => load(); window.addEventListener('focus', onFocus);
    return () => { live = false; db.removeChannel(channel); window.removeEventListener('focus', onFocus); };
  }, []);
  const mutate = async (payload: object) => { setBusy(true); setError(''); try { await request(payload); const { data, error } = await db!.from('ranking').select('id,name,position').order('position'); if (error) throw error; setPeople(data || []); return true; } catch (e) { setError(e instanceof Error ? e.message : 'Could not save the change'); return false; } finally { setBusy(false); } };
  const move = async (person: Person, position: number) => { if (!Number.isInteger(position) || position < 1 || position > people.length) { setError(`Choose a rank from 1 to ${people.length}.`); return; } await mutate({ action: 'move', id: person.id, position }); };
  const onDragEnd = (event: DragEndEvent) => { if (event.over && event.active.id !== event.over.id) { const person = people.find(p => p.id === event.active.id); const destination = people.find(p => p.id === event.over!.id); if (person && destination) move(person, destination.position); } };
  const podium = [people[1], people[0], people[2]];
  const visible = people.slice(3).filter(p => p.name.toLocaleLowerCase().includes(query.toLocaleLowerCase()));
  return <>
    {!accepted && <div className="warning-overlay"><section className="warning-card" role="dialog" aria-modal="true" aria-labelledby="warning-title"><div className="warning-top"><span><TriangleAlert size={18}/> CONTENT WARNING</span><span>EL RANKO / 001</span></div><div className="warning-mark"><TriangleAlert size={34}/></div><h1 id="warning-title">Before entering<br/>El Ranko</h1><div className="warning-copy"><p>This website was created purely for fun and entertainment. The rankings are subjective and are not intended to offend, disrespect or harm anyone.</p><p>If your name or someone else's name appears on this website and you do not want it to be included, you can remove it directly from the ranking.</p><p>Please be respectful and responsible when using this website.</p></div><div className="warning-actions"><button className="primary wide" onClick={() => setAccepted(true)}>I understand — Enter El Ranko</button><button className="leave" onClick={onLeave}>Leave website</button></div></section></div>}
    <div className={`site ${accepted ? 'entered' : ''}`} inert={!accepted}>
      <header><div className="header-inner"><div className="brand"><span className="brand-icon"><Crown size={18}/></span><strong>El Ranko</strong></div><div className="header-actions"><span className="count"><b>{people.length}</b> names</span><span className={`live ${online ? '' : 'offline'}`}>{online ? <Wifi size={15}/> : <WifiOff size={15}/>}<span>{online ? 'Live' : 'Offline'}</span></span><button className="header-icon" aria-label="Search names" onClick={() => setSearchOpen(!searchOpen)}><Search size={20}/></button><button className="header-icon" aria-label="Toggle theme" onClick={() => setDark(!dark)}>{dark ? <Sun size={20}/> : <Moon size={20}/>}</button><button className="primary add-button" onClick={() => setAddOpen(true)}><Plus size={18}/> <span>Add name</span></button></div></div></header>
      <main className="rank-shell"><div className="board-top"><span><Crown size={17}/> EL RANKO / LIVE RANKING</span><span>OPEN TO EVERYONE</span></div><div className="hero"><div><span className="eyebrow">SHARED RANKING</span><h1>The ranking</h1><p>Move a name to change its position. Changes are live for everyone.</p></div><span className="hero-count">{people.length} names</span></div>
      {error && <div className="error" role="alert">{error}<button onClick={() => setError('')} aria-label="Dismiss error"><X size={16}/></button></div>}
      {loading ? <div className="state">Loading the ranking…</div> : people.length === 0 ? <div className="state empty"><Crown size={32}/><h2>The podium is waiting</h2><p>Be the first to add a name.</p><button className="primary" onClick={() => setAddOpen(true)}>Add the first name</button></div> : <DndContext sensors={sensors} onDragEnd={onDragEnd}><SortableContext items={people.map(p => p.id)} strategy={verticalListSortingStrategy}><section className="podium-section" aria-label="Top three"><div className="podium">{podium.map(p => p && <div className={`podium-place place-${p.position}`} key={p.id}><div className="podium-person"><span className="podium-medal">{p.position === 1 ? <Crown size={26}/> : <Medal size={24}/>}</span><RankCard person={p} rank={p.position} onRemove={setRemove} onMove={move}/></div><div className="pillar"><span>{String(p.position).padStart(2,'0')}</span></div></div>)}</div></section><section className="list-section"><div className="list-heading"><div><p className="eyebrow">FROM FOURTH PLACE</p><h2>Other names</h2></div><span>Drag to reorder <GripVertical size={16}/></span></div>{searchOpen && <div className="search-box"><Search size={19}/><input autoFocus placeholder="Search names…" value={query} onChange={e => setQuery(e.target.value)}/><button onClick={() => { setQuery(''); setSearchOpen(false); }} aria-label="Close search"><X size={18}/></button></div>}<div className="rank-list">{visible.map(p => <RankCard key={p.id} person={p} rank={p.position} onRemove={setRemove} onMove={move}/>)}{visible.length === 0 && <p className="no-results">{query ? 'No names match your search.' : 'More names will appear here.'}</p>}</div></section></SortableContext></DndContext>}
      </main><footer>El Ranko <span>For fun only.</span></footer>
    </div>
    {addOpen && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setAddOpen(false); }}><form className="modal" onSubmit={async e => { e.preventDefault(); if (!newName.trim()) return; if (await mutate({ action: 'add', name: newName.trim() })) { setNewName(''); setAddOpen(false); } }}><button type="button" className="modal-close" onClick={() => setAddOpen(false)}><X size={20}/></button><p className="eyebrow">JOIN THE LINEUP</p><h2>Add a name</h2><p>New names start at the bottom of the ranking.</p><input autoFocus maxLength={100} placeholder="Enter full name" value={newName} onChange={e => setNewName(e.target.value)}/>{error && <p className="form-error" role="alert">{error}</p>}<button className="primary wide" disabled={busy || !newName.trim()}>Add Name</button></form></div>}
    {remove && <div className="modal-backdrop"><div className="modal"><p className="eyebrow">PLEASE CONFIRM</p><h2>Remove {remove.name}?</h2><p>Are you sure you want to remove this name? Only remove a name if the person does not wish to be included in El Ranko.</p>{error && <p className="form-error" role="alert">{error}</p>}<div className="modal-actions"><button onClick={() => setRemove(null)}>Cancel</button><button className="danger-button" disabled={busy} onClick={async () => { if (await mutate({ action: 'remove', id: remove.id })) setRemove(null); }}>Remove name</button></div></div></div>}
  </>;
}

function Gate() {
  const [blocked, setBlocked] = useState(() => localStorage.getItem('el-ranko-left') === 'true');
  const leave = () => { localStorage.setItem('el-ranko-left', 'true'); setBlocked(true); };
  if (blocked) return <main className="blocked-screen"><div className="warning-mark"><Crown size={26}/></div><p className="eyebrow">EL RANKO</p><h1>You chose to leave.</h1><p>This browser can no longer enter the ranking.</p></main>;
  return <App onLeave={leave}/>;
}

createRoot(document.getElementById('root')!).render(<React.StrictMode><Gate/></React.StrictMode>);
