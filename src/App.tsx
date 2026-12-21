import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, BookOpen, LocateFixed, Minus, Plus, Search, Shuffle, X } from 'lucide-react';
import { customItems, getCollection, getBrowserEdition, getPreviewUrl } from './data/canonical';
import type { CollectionItem, MuseumCategory } from './types';
import { runtimeExpectation, type OriginalRuntime } from './components/ArtworkCard';
import GalleryCanvas, { type GalleryCamera, type GalleryCanvasHandle } from './components/GalleryCanvas';
import SketchPlayer from './components/SketchPlayer';

const categories: MuseumCategory[] = ['Geometry', 'Particles', 'Nature', 'Sound', 'Pixels', 'Play', 'Studies'];
type CollectionView = 'live' | 'archive' | 'all';
const runtimeFiles = import.meta.glob<{ items: Record<string, OriginalRuntime> }>('./data/runtime.json', { eager: true, import: 'default' });
const originalRuntime = runtimeFiles['./data/runtime.json']?.items || {};
const customIds = new Set(customItems.map((item) => item.id));
const openingOrder = ['p5-nature-of-code-autonomous-agents-flow-field', 'p5-nature-of-code-autonomous-agents-heart-path-steering', 'p5-oop-cut-through-particles', 'p5-nature-of-code-autonomous-agents-morocco-flag', 'p5-oop-gear-redo', 'p5-oop-mountain'];
const openingPosition = (item: CollectionItem) => {
  const position = openingOrder.indexOf(item.id);
  return position < 0 ? openingOrder.length : position;
};

function IndexThumbnail({ item }: { item: CollectionItem }) {
  const [missing, setMissing] = useState(false);
  const url = getPreviewUrl(item);
  return <span className="index-thumbnail" aria-hidden="true">{missing || !url ? <span>✳</span> : <img src={url} alt="" loading="lazy" onError={() => setMissing(true)} />}</span>;
}

export default function App() {
  const collection = useMemo(() => getCollection(), []);
  const [selected, setSelected] = useState<CollectionItem | null>(() => collection.find((item) => item.id === new URLSearchParams(location.search).get('art')) || null);
  const [indexOpen, setIndexOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [category, setCategory] = useState<MuseumCategory | 'All'>('All');
  const [query, setQuery] = useState('');
  const [view, setView] = useState<CollectionView>('all');
  const [camera, setCamera] = useState<GalleryCamera>({ zoom: 1, visible: 0 });
  const gallery = useRef<GalleryCanvasHandle>(null);
  const panel = useRef<HTMLDivElement>(null);
  const lastFocused = useRef<HTMLElement | null>(null);
  const panelTrigger = useRef<HTMLElement | null>(null);
  const galleryNodes = useRef<HTMLDivElement>(null);
  const live = useMemo(() => collection.filter((item) => !!getBrowserEdition(item)), [collection]);
  const archive = useMemo(() => collection.filter((item) => !getBrowserEdition(item)), [collection]);
  const viewItems = useMemo(() => collection.filter((item) => view === 'all' || (view === 'live' ? !!getBrowserEdition(item) : !getBrowserEdition(item))), [collection, view]);
  const searchedItems = useMemo(() => {
    const search = query.toLowerCase().trim();
    return viewItems.filter((item) => `${item.title} ${item.description} ${item.technologies.join(' ')} ${item.category}`.toLowerCase().includes(search));
  }, [query, viewItems]);
  const filtered = useMemo(() => searchedItems.filter((item) => category === 'All' || item.category === category)
    .sort((a, b) => Number(Boolean(b.featured) && customIds.has(b.id)) - Number(Boolean(a.featured) && customIds.has(a.id)) || Number(Boolean(b.featured)) - Number(Boolean(a.featured)) || Number(!!getBrowserEdition(b)) - Number(!!getBrowserEdition(a)) || openingPosition(a) - openingPosition(b) || a.title.localeCompare(b.title)), [searchedItems, category]);

  const openArtwork = useCallback((item: CollectionItem) => {
    lastFocused.current = document.activeElement as HTMLElement;
    const url = new URL(location.href); url.searchParams.set('art', item.id);
    history.pushState({ art: item.id }, '', url);
    setIndexOpen(false); setAboutOpen(false); setSelected(item);
  }, []);
  const closeArtwork = useCallback(() => {
    setSelected(null);
    const url = new URL(location.href); url.searchParams.delete('art');
    history.replaceState({}, '', url);
    requestAnimationFrame(() => {
      if (lastFocused.current?.isConnected) lastFocused.current.focus();
      else galleryNodes.current?.querySelector<HTMLElement>('.gallery-surface')?.focus();
    });
  }, []);
  const closePanel = useCallback(() => {
    setIndexOpen(false); setAboutOpen(false);
    requestAnimationFrame(() => panelTrigger.current?.focus());
  }, []);
  const showIndex = () => { panelTrigger.current = document.activeElement as HTMLElement; setAboutOpen(false); setIndexOpen(true); };
  const showAbout = () => { panelTrigger.current = document.activeElement as HTMLElement; setIndexOpen(false); setAboutOpen(true); };
  const locate = (item: CollectionItem) => {
    setIndexOpen(false);
    requestAnimationFrame(() => gallery.current?.focusArtwork(item.id));
  };
  const surprise = () => {
    const choices = filtered.filter((item) => !!getBrowserEdition(item));
    const pool = choices.length ? choices : filtered;
    const item = pool[Math.floor(Math.random() * pool.length)];
    if (item) gallery.current?.focusArtwork(item.id);
  };
  const navigateArtwork = (direction: -1 | 1) => {
    const available = filtered.length ? filtered : collection;
    const position = available.findIndex((item) => item.id === selected?.id);
    openArtwork(available[(position + direction + available.length) % available.length]);
  };
  useEffect(() => {
    const navigate = () => {
      const id = new URLSearchParams(location.search).get('art');
      const item = collection.find((candidate) => candidate.id === id) || null;
      setSelected(item);
      if (id && !item) { const url = new URL(location.href); url.searchParams.delete('art'); history.replaceState({}, '', url); }
    };
    navigate();
    window.addEventListener('popstate', navigate);
    return () => window.removeEventListener('popstate', navigate);
  }, [collection]);
  useEffect(() => {
    if (!indexOpen && !aboutOpen) return;
    const root = panel.current;
    const focusables = () => Array.from(root?.querySelectorAll<HTMLElement>('button:not([disabled]),input,a[href],select,[tabindex="0"]') || []);
    const timer = requestAnimationFrame(() => (indexOpen ? root?.querySelector<HTMLElement>('input') : focusables()[0])?.focus());
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); closePanel(); }
      if (event.key === 'Tab') {
        const controls = focusables(); const first = controls[0]; const last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    window.addEventListener('keydown', key);
    return () => { cancelAnimationFrame(timer); window.removeEventListener('keydown', key); };
  }, [indexOpen, aboutOpen, closePanel]);

  const panelOpen = indexOpen || aboutOpen;
  return <>
    <div className="canvas-museum" inert={selected !== null || panelOpen} aria-hidden={selected !== null || panelOpen} ref={galleryNodes}>
      <a className="skip-link" href="#collection-index" onClick={(event) => { event.preventDefault(); showIndex(); }}>Open the collection index</a>
      <main className="canvas-world">
        <GalleryCanvas ref={gallery} items={filtered} runtime={originalRuntime} onOpen={openArtwork} onCameraChange={setCamera} />
        {!filtered.length && <div className="canvas-empty"><span>∅</span><p>No explorations match this selection.</p><button onClick={showIndex}>Change the search <ArrowUpRight size={15} /></button></div>}
      </main>
      <header className="gallery-header">
        <button className="gallery-wordmark" aria-label="GEN · Return to the beginning" onClick={() => gallery.current?.reset()}>gen<span>✳</span></button>
        <span className="gallery-signature">A museum of code<br />Salah-Eddine Lachkar</span>
        <div className="header-actions"><button className="collection-toggle" onClick={showIndex} aria-label="Open collection index"><Search size={15} /><span>Collection</span><small>{collection.length}</small></button><button className="gallery-about" onClick={showAbout} aria-label="About this museum"><BookOpen size={17} /></button></div>
      </header>
      <div className="gallery-bottom">
        <div className="gallery-locator"><span className="locator-mark" aria-hidden="true">+</span><span>{view === 'all' ? 'An open collection' : view === 'live' ? 'Open to play' : 'Preserved source'}<br /><small>Move / explore / make</small></span></div>
        <div className="gallery-controls" role="group" aria-label="Gallery controls">
          <button aria-label="Zoom out" onClick={() => gallery.current?.zoomOut()}><Minus size={16} /></button>
          <span className="zoom-level" aria-label={`Zoom ${Math.round(camera.zoom * 100)} percent`}>{Math.round(camera.zoom * 100)}%</span>
          <button aria-label="Zoom in" onClick={() => gallery.current?.zoomIn()}><Plus size={16} /></button>
          <span className="control-divider" />
          <button aria-label="Return to the beginning" title="Return to the beginning" onClick={() => gallery.current?.reset()}><LocateFixed size={17} /></button>
          <button aria-label="Find another artwork" title="Find another artwork" onClick={surprise}><Shuffle size={16} /></button>
        </div>
        <button className="gallery-index-link" onClick={showIndex}>The whole collection <ArrowUpRight size={15} /></button>
      </div>
    </div>
    {panelOpen && <div className="index-backdrop" onPointerDown={(event) => { if (event.target === event.currentTarget) closePanel(); }}>
      <div className={`museum-panel${aboutOpen ? ' about-panel' : ''}`} role="dialog" aria-modal="true" aria-labelledby={indexOpen ? 'index-title' : 'museum-story-title'} ref={panel}>
        <div className="panel-top"><span>GEN / {indexOpen ? 'Index' : 'The story'}</span><button className="panel-close" aria-label={indexOpen ? 'Close collection index' : 'Close museum story'} onClick={closePanel}><X size={20} /></button></div>
        {indexOpen ? <>
          <div className="index-heading"><h1 id="index-title">The collection<span>.</span></h1><span>{collection.length} explorations</span></div>
          <div className="index-search"><Search size={18} /><label className="sr-only" htmlFor="artwork-search">Search the collection</label><input id="artwork-search" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="A name, an idea, a technology…" />{query && <button aria-label="Clear search" onClick={() => setQuery('')}><X size={17} /></button>}</div>
          <div className="index-views" role="group" aria-label="Collection view">
            <button aria-pressed={view === 'all'} onClick={() => setView('all')}>Everything <span>{collection.length}</span></button>
            <button aria-pressed={view === 'live'} onClick={() => setView('live')}>Playable <span>{live.length}</span></button>
            <button aria-pressed={view === 'archive'} onClick={() => setView('archive')}>The archive <span>{archive.length}</span></button>
          </div>
          <div className="index-categories" role="group" aria-label="Filter by category">{(['All', ...categories] as const).map((name) => {
            const count = name === 'All' ? searchedItems.length : searchedItems.filter((item) => item.category === name).length;
            return <button key={name} aria-pressed={category === name} aria-label={`${name}, ${count} ${count === 1 ? 'exploration' : 'explorations'}`} onClick={() => setCategory(name)}>{name}<span aria-hidden="true">{count}</span></button>;
          })}</div>
          <div className="index-results-note"><span role="status" aria-live="polite" aria-atomic="true">{filtered.length} {filtered.length === 1 ? 'exploration' : 'explorations'}</span><span>Open a piece, or find it on the canvas ↗</span></div>
          <div className="index-results" id="collection-index">
            {filtered.map((item, index) => {
              const expectation = runtimeExpectation(item, originalRuntime[item.id]);
              const statusLabel = expectation.state === 'archive' ? 'Archive' : expectation.state === 'interaction' ? 'Input needed' : expectation.state === 'needs-care' ? 'Needs care' : 'Open to play';
              return <div className="index-row" key={item.id} data-artwork-id={item.id} data-category={item.category} data-runtime-state={expectation.state}>
                <button className="index-artwork" onClick={() => openArtwork(item)} aria-label={`Explore ${item.title}`}>
                  <IndexThumbnail item={item} /><span className="index-row-text"><span className="index-row-kicker">{String(index + 1).padStart(3, '0')} / {item.category}</span><strong>{item.title}</strong><span className="index-row-tech">{item.technologies.slice(0, 3).join(' / ')} <i /> {statusLabel}</span></span><ArrowUpRight size={17} />
                </button>
                <button className="index-locate" aria-label={`Locate ${item.title} in the gallery`} title="Find on the canvas" onClick={() => locate(item)}><LocateFixed size={17} /></button>
              </div>;
            })}
            {!filtered.length && <div className="index-empty"><span>∅</span><p>No explorations match yet.</p><button onClick={() => { setQuery(''); setCategory('All'); setView('all'); }}>See the whole collection <ArrowUpRight size={15} /></button></div>}
          </div>
          <div className="index-footnote">Open a piece to explore its original artwork, controls and code.</div>
        </> : <div className="museum-story">
          <span className="story-symbol" aria-hidden="true">✳</span><h1 id="museum-story-title">It started<br />with a <em>sketch.</em></h1>
          <p className="story-lead">Before this was a collection, it was a way to learn.</p>
          <p>In my early coding years, Daniel Shiffman and The Coding Train showed me that a few lines of code could become something alive: a flock, a forest, a world of moving particles.</p>
          <p>This museum brings those studies together with my own explorations. A place to revisit ideas, understand how they work, and keep making.</p>
          <div className="story-credit"><span>With a big thank you to</span><a href="https://thecodingtrain.com/" target="_blank" rel="noreferrer">Daniel Shiffman & The Coding Train <ArrowUpRight size={17} /></a><a href="https://www.youtube.com/@TheCodingTrain" target="_blank" rel="noreferrer">Watch the lessons <ArrowUpRight size={15} /></a></div>
          <div className="story-signature"><span>A museum by<br />Salah-Eddine Lachkar</span><ArrowDownRight size={39} strokeWidth={1} /></div>
        </div>}
      </div>
    </div>}
    {selected && <SketchPlayer key={selected.id} item={selected} onClose={closeArtwork} onNavigate={navigateArtwork} />}
  </>;
}
