import { useState } from 'react';
import { ArrowLeft, Check, LockKeyhole, BriefcaseBusiness, RefreshCw, MoveUpRight } from 'lucide-react';
import type { ChainDisc, useChainCollection } from '@/lib/arcade/chainDiscs';
import {
  chainMoldNumbers,
  chainMoldProfile,
} from '../../../../supabase/functions/_shared/arcade/chainRattle';
import './chain-disc-bag.css';

// Hand-cut foil stamps use the same small square grid as the cartridge's park artwork.
const stamps: Record<ChainDisc['stamp'], string> = {
  chains:
    'M3 3h15v2H3z M4 5h2v4h2v3H6V9H4z M9 5h2v7H9z M14 5h2v4h-2v3h-2V9h2z M5 12h12v2h-2v2H7v-2H5z M10 16h2v3h-2z M7 19h8v1H7z',
  apple:
    'M10 5V2h2v3h-1v2H9V5z M12 4V2h5v2h-2v2h-3z M6 7h3v1h3V7h4v1h2v2h1v5h-1v2h-2v2h-4v-1H9v1H6v-2H4v-2H3v-5h1V8h2z M6 10v3h2v-3z',
  swift: 'M1 2h3v2h4v2h4v3h2V8h3V6h3v2h2v2h-3v2h-2v2h-4v1h-3v2H7v2H4v-2l3-3H4v-2h4v-2H6V8H4V6H2V4H1z',
  lantern:
    'M8 2h6v1h2v4h-2V4H8v3H6V3h2z M5 7h12v2h1v1h-2v7h1v2H5v-2h1v-7H4V9h1z M8 10v6h6v-6z M11 10l2 4-2 2-2-2z M7 19h8v1H7z',
  peak: 'M1 17h2v-3h2v-3h2V8h2V5h2V2h2v3h2v3h2v3h2v3h2v3h1v2H1z M8 11l3-2 2 2 2-1-3-6z M2 20h18v1H2z',
  sunrise:
    'M10 1h2v4h-2z M2 4h2v2h2v2H4V6H2z M17 6h2V4h2v2h-2v2h-2z M1 10h4v2H1z M17 10h5v2h-5z M5 14v-3h2V9h2V8h4v1h2v2h2v3z M2 15h18v2H2z M5 18h12v1H5z M8 20h6v1H8z',
};

const ratingLabels = [
  ['speed', 'Speed', 'Power needed'],
  ['glide', 'Glide', 'Carry'],
  ['turn', 'Turn', 'Early bend'],
  ['fade', 'Fade', 'Late bend'],
] as const;

export function ChainDiscArt({ disc }: { disc: ChainDisc }) {
  return (
    <svg
      className="cr-disc-art"
      viewBox="0 0 68 50"
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
      data-disc-stamp={disc.stamp}
    >
      <path fill="#10271f" d="M21 10h26v2h9v3h5v4h3v13h-3v5h-5v3h-9v2H21v-2h-9v-3H7v-5H4V19h3v-4h5v-3h9z" />
      <path fill={disc.rim} d="M21 7h26v2h9v3h5v4h3v15h-3v5h-5v3h-9v2H21v-2h-9v-3H7v-5H4V16h3v-4h5V9h9z" />
      <path fill={disc.face} d="M21 7h26v2h9v3h5v5h2v8h-2v5h-5v3h-9v2H21v-2h-9v-3H7v-5H5v-8h2v-5h5V9h9z" />
      <path
        fill={disc.rim}
        opacity=".52"
        d="M22 10h24v1H22z M15 12h6v1h-6z M11 15h3v1h-3z M9 18h1v5H9z M12 26h2v2h-2z M15 29h6v1h-6z M22 31h24v1H22z M48 29h6v1h-6z M55 27h2v1h-2z M58 18h1v5h-1z"
      />
      <path fill="#fff2cf" opacity=".72" d="M23 8h18v1H23z M14 11h7v1h-7z M9 14h3v2H9z" />
      <path fill={disc.ink} opacity=".76" d="M8 30h2v3H8z M13 34h6v2h-6z M23 37h22v1H23z M50 35h5v1h-5z" />
      <path fill={disc.ink} fillRule="evenodd" transform="translate(22 10)" d={stamps[disc.stamp]} />
    </svg>
  );
}

type BagCollection = Pick<
  ReturnType<typeof useChainCollection>,
  'items' | 'equipped' | 'equip' | 'loading' | 'syncError' | 'refresh'
>;

interface BagProps {
  collection: BagCollection;
  onBack: () => void;
  onTestFlight: (disc: ChainDisc) => void;
  initialDiscId?: ChainDisc['id'];
}
export function ChainDiscBag({ collection, onBack, onTestFlight, initialDiscId }: BagProps) {
  const { items, equipped, equip } = collection;
  const [selectedId, setSelectedId] = useState(initialDiscId ?? equipped.id);
  const [refreshing, setRefreshing] = useState(false);
  const [retryError, setRetryError] = useState('');
  const selected = items.find(({ disc }) => disc.id === selectedId) ?? items[0];
  const ratings = selected && chainMoldNumbers(chainMoldProfile(selected.disc.id));
  const count = items.filter((item) => item.earned).length;
  const selectedEquipped = selected?.disc.id === equipped.id;
  async function retry() {
    if (refreshing) return;
    setRefreshing(true);
    setRetryError('');
    try {
      await collection.refresh();
    } catch (error) {
      setRetryError(error instanceof Error ? error.message : 'Couldn’t sync Daily progress.');
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <section className="cr-disc-bag" aria-label="Disc bag">
      <header className="cr-bag-header">
        <BriefcaseBusiness size={17} aria-hidden="true" />
        <h2>Disc bag</h2>
        <span className="cr-bag-count" aria-label={`${count} of ${items.length} discs collected`}>
          {count} / {items.length}
        </span>
        <button className="cr-back" type="button" aria-label="Back" onClick={onBack}>
          <ArrowLeft size={17} />
        </button>
      </header>
      <div className="cr-bag-body">
        <div className="cr-disc-shelf" role="group" aria-label="Disc library">
          {items.map(({ disc, earned }) => {
            const wearing = disc.id === equipped.id;
            const state = wearing ? 'equipped' : earned ? 'owned' : 'locked';
            return (
              <button
                key={disc.id}
                type="button"
                className="cr-disc-slot"
                aria-label={`Inspect ${disc.name}, ${state}`}
                aria-pressed={disc.id === selected?.disc.id}
                data-disc-id={disc.id}
                data-owned={earned}
                data-chain-default-choice={disc.id === (initialDiscId ?? equipped.id) || undefined}
                onFocus={() => setSelectedId(disc.id)}
                onClick={(event) => {
                  setSelectedId(disc.id);
                  // The Pocket A key and native keyboard activation click the focused stamp.
                  // A touch first inspects it, leaving the separate Equip button in place.
                  if (event.detail > 0) event.currentTarget.focus({ preventScroll: true });
                  else if (earned && !wearing) equip(disc.id);
                  else onTestFlight(disc);
                }}
              >
                <ChainDiscArt disc={disc} />
                <span className="cr-disc-slot-name">{disc.name}</span>
                {wearing ? (
                  <Check className="cr-disc-badge" size={13} aria-hidden="true" />
                ) : (
                  !earned && <LockKeyhole className="cr-disc-badge" size={11} aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>
        {selected && (
          <section
            className="cr-disc-details"
            aria-label="Disc details"
            aria-live="polite"
            data-selected-disc={selected.disc.id}
          >
            <div className="cr-disc-showcase" aria-hidden="true">
              <ChainDiscArt disc={selected.disc} />
            </div>
            <div className="cr-disc-name">
              <h3>{selected.disc.name}</h3>
              <span>{selectedEquipped ? 'Equipped' : selected.earned ? 'Owned' : 'Locked'}</span>
            </div>
            <p className="cr-disc-mold">{selected.disc.moldType}</p>
            <dl className="cr-disc-ratings" aria-label="Flight ratings">
              {ratingLabels.map(([key, label, meaning]) => (
                <div key={key}>
                  <dt>{label}</dt>
                  <dd>
                    <strong>{ratings[key]}</strong>
                    <small>{meaning}</small>
                  </dd>
                </div>
              ))}
            </dl>
            <p className="cr-disc-flight">{selected.disc.flightNote}</p>
            {!selected.earned && <p className="cr-disc-requirement">{selected.disc.unlockText}</p>}
            {!selected.earned && (
              <div className="cr-disc-progress">
                <progress
                  aria-label={`${selected.disc.name} unlock progress`}
                  value={selected.current}
                  max={selected.goal}
                />
                <span>
                  {selected.current} / {selected.goal}
                </span>
              </div>
            )}
            <div className="cr-disc-actions">
              <button
                type="button"
                className="cr-disc-test"
                onClick={() => onTestFlight(selected.disc)}
                aria-label="Test flight"
              >
                <MoveUpRight size={14} aria-hidden="true" /> Test flight
              </button>
              {selected.earned && !selectedEquipped && (
                <button
                  type="button"
                  className="cr-disc-equip"
                  aria-label={`Equip ${selected.disc.name}`}
                  onClick={() => equip(selected.disc.id)}
                >
                  <span>
                    <kbd>A</kbd> Equip
                  </span>{' '}
                  <Check size={14} aria-hidden="true" />
                </button>
              )}
            </div>
          </section>
        )}
      </div>
      <footer className="cr-bag-footer">
        <p>Practice &amp; courses use your disc. Daily uses standard flight for every disc.</p>
        {collection.loading && <p role="status">Syncing Daily progress…</p>}
        {(collection.syncError || retryError) && (
          <div className="cr-bag-sync">
            <span role="status">{retryError || collection.syncError}</span>
            <button
              type="button"
              aria-label="Sync Daily progress"
              disabled={refreshing || !navigator.onLine}
              onClick={() => void retry()}
            >
              <RefreshCw size={14} aria-hidden="true" />
            </button>
          </div>
        )}
      </footer>
    </section>
  );
}
