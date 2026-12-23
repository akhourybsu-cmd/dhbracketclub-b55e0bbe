import { useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, LibraryBig, Loader2, Search, SearchX, X } from 'lucide-react';
import { toast } from 'sonner';
import { useClub } from '@/contexts/ClubContext';
import { useClubAssets } from '@/hooks/useClubAssets';
import type { InstalledAsset } from '@/types/assets';
import { AssetCard } from './AssetCard';
import { InstallAssetSheet } from './InstallAssetSheet';
import { collections, describeAsset } from './catalog';
import './library.css';

const views = [
  { key: 'all', label: 'All apps' },
  { key: 'installed', label: 'Installed' },
  { key: 'available', label: 'Available' },
] as const;

export function ClubAssetLibrary() {
  const { club } = useClub();
  const state = useClubAssets();
  const { installedAssets, allAssets, loading, installedAssetsFailed, catalogFailed, refresh } = state;
  const [params, setParams] = useSearchParams();
  const view = views.find(item => item.key === params.get('view'))?.key ?? 'all';
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const searchBox = useRef<HTMLInputElement>(null);

  const listings = useMemo(() => allAssets.filter(a => a.is_active !== false).map(describeAsset), [allAssets]);
  const installs = new Map(installedAssets.map(row => [row.asset_id, row]));
  const active = listings.find(item => item.asset.id === selected);
  const categories = collections.filter(category => listings.some(item => item.group === category.id));
  const category = categories.find(item => item.id === params.get('category'))?.id;
  const installedCount = listings.filter(item => installs.has(item.asset.id)).length;
  const totals = { all: listings.length, installed: installedCount, available: listings.length - installedCount };
  const terms = query.trim().toLowerCase().split(/\s+/);
  const matches = listings.filter(item =>
    (view === 'all' || installs.has(item.asset.id) === (view === 'installed')) &&
    (!category || category === item.group) && terms.every(term => item.search.includes(term)),
  );

  function filter(key: 'category' | 'view', value?: string) {
    const next = new URLSearchParams(params);
    if (value && value !== 'all') next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true, preventScrollReset: true });
  }

  function removed(snapshot: InstalledAsset) {
    setSelected(null);
    toast.success(`${snapshot.asset.name} removed from ${club?.name}`, {
      duration: 6500,
      action: {
        label: 'Undo',
        onClick: () => {
          state.restore(snapshot).catch(() => toast.error('Couldn’t restore this app. Refresh the library and try again.'));
        },
      },
    });
  }

  return (
    <div className="member-page asset-shelf">
      <Link className="shelf-back" to="/club/settings?tab=apps"><ArrowLeft size={16} /> Club Settings</Link>
      <header className="shelf-intro">
        <div>
          <p><LibraryBig size={15} /> {club?.name}</p>
          <h1>Asset Library</h1>
        </div>
        <label className="shelf-search">
          <Search size={18} aria-hidden />
          <input ref={searchBox} type="search" aria-label="Search apps" placeholder="Search apps, games and more" value={query} onChange={e => setQuery(e.target.value)} />
          {query && <button aria-label="Clear search" onClick={() => { setQuery(''); searchBox.current?.focus(); }}><X size={18} /></button>}
        </label>
      </header>
      {loading ? (
        <div className="shelf-empty" role="status"><Loader2 className="animate-spin" /> Loading apps…</div>
      ) : installedAssetsFailed || catalogFailed ? (
        <div className="shelf-empty" role="alert">
          <strong>Couldn’t load {installedAssetsFailed ? 'your club’s installations' : 'the catalog'}.</strong>
          <button onClick={() => void refresh()}>Try again</button>
        </div>
      ) : (
        <>
          <div className="shelf-controls">
            <div className="shelf-views" role="group" aria-label="App status">
              {views.map(({ key, label }) => (
                <button key={key} aria-label={label} aria-pressed={view === key} onClick={() => filter('view', key)}>
                  {label} <span>{totals[key]}</span>
                </button>
              ))}
            </div>
            {categories.length > 1 && (
              <div className="shelf-categories" role="group" aria-label="Categories">
                <button aria-pressed={!category} onClick={() => filter('category')}>All</button>
                {categories.map(({ id, label, icon: Icon }) => (
                  <button key={id} aria-pressed={category === id} onClick={() => filter('category', category === id ? undefined : id)}>
                    <Icon size={15} /> {label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <p role="status" className="sr-only">{matches.length} {matches.length === 1 ? 'app' : 'apps'} shown</p>
          {categories.map(({ id, label, icon: Icon }) => {
            const items = matches.filter(item => item.group === id);
            if (!items.length) return null;
            return (
              <section className="shelf-collection" aria-labelledby={`shelf-${id}`} key={id}>
                <h2 id={`shelf-${id}`}><Icon size={19} />{label} <span>{items.length}</span></h2>
                <div className="shelf-grid">
                  {items.map(item => (
                    <AssetCard key={item.asset.id} listing={item} installed={installs.get(item.asset.id)}
                      onSelect={button => { opener.current = button; setSelected(item.asset.id); }} />
                  ))}
                </div>
              </section>
            );
          })}
          {!matches.length && (
            <div className="shelf-empty">
              {view === 'available' && !totals.available && totals.all ? <Check /> : <SearchX />}
              <strong>{!totals.all ? 'No apps in the catalog yet' : !totals[view]
                ? view === 'installed' ? 'Your club hasn’t added any apps yet' : 'Your club has every app'
                : 'No matches for these filters'}</strong>
              {!!totals.all && <button onClick={() => { setQuery(''); setParams({}, { replace: true }); }}>Browse all apps</button>}
            </div>
          )}
          {active && (
            <InstallAssetSheet
              key={active.asset.id}
              listing={active}
              installed={installs.get(active.asset.id)}
              actions={state}
              onRemoved={removed}
              onClose={() => setSelected(null)}
              returnFocus={() => (opener.current?.isConnected ? opener.current : searchBox.current)?.focus({ preventScroll: true })}
            />
          )}
        </>
      )}
    </div>
  );
}
