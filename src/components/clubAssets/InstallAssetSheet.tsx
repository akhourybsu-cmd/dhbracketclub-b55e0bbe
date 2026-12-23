import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight, BookOpen, Check, ChevronRight, Crown, Eye, EyeOff, Loader2,
  MapPin, Power, Settings2, Trash2,
} from 'lucide-react';
import { useClub } from '@/contexts/ClubContext';
import type { useClubAssets } from '@/hooks/useClubAssets';
import { FeatureOnboardingModal } from '@/components/onboarding/FeatureOnboardingModal';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import type { InstalledAsset } from '@/types/assets';
import { AssetArtwork } from './AssetArtwork';
import { setupLink, type Listing } from './catalog';

interface Props {
  listing: Listing;
  installed?: InstalledAsset;
  actions: Pick<ReturnType<typeof useClubAssets>, 'install' | 'setEnabled' | 'setVisible' | 'uninstall' | 'refresh'>;
  onRemoved: (snapshot: InstalledAsset) => void;
  onClose: () => void;
  returnFocus: () => void;
}

type Operation = 'install' | 'power' | 'visibility' | 'remove';
type Receipt = 'Installed' | 'Enabled' | 'Visible';

export function InstallAssetSheet({ listing, installed, actions, onRemoved, onClose, returnFocus }: Props) {
  const { club, isAppAdmin, isPlatformOwner } = useClub();
  const { asset, name, description, location, path, tour, group } = listing;
  const [pending, setPending] = useState<Operation | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [problem, setProblem] = useState('');
  const [preview, setPreview] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const details = useRef<HTMLDivElement>(null);
  const inFlight = useRef(false);
  const setup = setupLink(asset.slug, { isAppAdmin, isPlatformOwner });
  const ready = installed?.enabled && installed.visible_to_members;
  const showReceipt = !!receipt && !!installed?.enabled && (receipt !== 'Visible' || ready);
  const play = group === 'games' || group === 'pocket';
  const discovery = group === 'games' || group === 'pocket' ? `Compete → ${location}` : location;
  const canOpen = ready && path;
  const busy = !!pending;

  function resetView() {
    details.current?.scrollTo?.(0, 0);
    details.current?.focus({ preventScroll: true });
  }

  async function change(operation: Operation) {
    if (inFlight.current) return;
    inFlight.current = true;
    setProblem('');
    setPending(operation);
    try {
      if (operation === 'install') {
        await actions.install(asset.id);
        setReceipt('Installed');
      } else if (installed) {
        if (operation === 'remove') {
          await actions.uninstall(installed.id);
          onRemoved(installed);
          return;
        }
        if (operation === 'power') {
          await actions.setEnabled(installed.id, !installed.enabled);
          if (!installed.enabled) setReceipt('Enabled');
        } else {
          await actions.setVisible(installed.id, !installed.visible_to_members);
          if (installed.enabled && !installed.visible_to_members) setReceipt('Visible');
        }
      }
      resetView();
    } catch {
      setProblem('Couldn’t confirm the change. Check your connection or reload the library before trying again.');
    } finally {
      setPending(null);
      inFlight.current = false;
    }
  }

  const loader = <Loader2 className="animate-spin" size={17} aria-hidden />;
  // Keep the old controls mounted until the write is confirmed. Optimistic
  // records in useClubAssets must never show the success animation.
  const installing = pending === 'install';
  const removing = pending === 'remove';
  const settings = setup && ready && (
    <Link to={setup.to} className="shelf-setup"><Settings2 size={16} /> {setup.label}<ChevronRight size={16} /></Link>
  );
  const launch = canOpen && !busy && (
    <Link className="shelf-primary" to={path} aria-label={`${play ? 'Play' : 'Open'} ${name}`}>
      {play ? 'Play' : 'Open'} {name} <ArrowUpRight size={17} />
    </Link>
  );

  return (
    <Sheet open onOpenChange={open => { if (!open && !busy) onClose(); }}>
      <SheetContent
        side="bottom" className="shelf-sheet"
        onCloseAutoFocus={event => { event.preventDefault(); returnFocus(); }}
        onOpenAutoFocus={event => { event.preventDefault(); resetView(); }}
        aria-busy={busy}
      >
        <div ref={details} className="shelf-scroll" tabIndex={-1}>
          {showReceipt ? (
            <div className="shelf-receipt">
              <div className="shelf-celebrate" aria-hidden>
                <AssetArtwork asset={asset} />
                <svg viewBox="0 0 48 48">
                  <circle cx="24" cy="24" r="22" />
                  <path d="m14 24 7 7 13-14" />
                </svg>
              </div>
              <div role="status">
                <p>{receipt === 'Visible' ? 'Visible to members' : receipt}</p>
                <SheetTitle>{name} {ready ? 'is ready' : 'is enabled'}</SheetTitle>
                <SheetDescription>
                  {ready ? `Find it under ${discovery}.` : 'It’s still hidden. Choose Show to members to share it with the club.'}
                </SheetDescription>
              </div>
              {settings}
            </div>
          ) : confirming ? (
            <div className="shelf-confirm">
              <Trash2 size={24} />
              <SheetTitle>Remove {name}?</SheetTitle>
              <SheetDescription>
                This removes the app from {club?.name}. Disable it instead to keep its settings and pause access.
              </SheetDescription>
            </div>
          ) : (
            <>
              <div className="shelf-feature"><AssetArtwork asset={asset} /></div>
              <div className="shelf-copy">
                <div className="shelf-place">
                  <MapPin size={14} />{location}
                  {asset.is_premium && <span><Crown size={14}/> Pro</span>}
                  {asset.category === 'experimental' && <span>Beta</span>}
                </div>
                <SheetTitle>{name}</SheetTitle>
                <SheetDescription>{description}</SheetDescription>
                {!!tour?.tags?.length && <ul>{tour.tags.slice(0, 3).map(tag => <li key={tag}>{tag}</li>)}</ul>}
                {tour && (
                  <button className="shelf-tour" disabled={busy} onClick={() => setPreview(true)}>
                    <BookOpen size={17} /> Preview member tour <ChevronRight size={16} />
                  </button>
                )}
                {installed && !installing ? (
                  <div className="shelf-management">
                    <button type="button" disabled={busy} onClick={() => change('power')} aria-label={installed.enabled ? 'Disable' : 'Enable'}>
                      <Power size={18} />
                      <span><strong>App access</strong>{installed.enabled ? 'Enabled' : 'Disabled for the club'}</span>
                      <b>{pending === 'power' ? loader : installed.enabled ? 'Disable' : 'Enable'}</b>
                    </button>
                    <button type="button" disabled={busy} onClick={() => change('visibility')} aria-label={installed.visible_to_members ? 'Hide from members' : 'Show to members'}>
                      {installed.visible_to_members ? <Eye size={18} /> : <EyeOff size={18} />}
                      <span><strong>Show to members</strong>{!installed.visible_to_members ? 'Hidden from menus' : installed.enabled ? 'Visible in menus' : 'When enabled'}</span>
                      <b>{pending === 'visibility' ? loader : installed.visible_to_members ? 'Hide' : 'Show'}</b>
                    </button>
                    {settings}
                    <button className="shelf-remove" title="Remove from club" disabled={busy} onClick={() => { setConfirming(true); setProblem(''); resetView(); }}>
                      <Trash2 size={16} /> Remove from club
                    </button>
                  </div>
                ) : (
                  <p className="shelf-notice">
                    <Eye size={16} /> <span>Adding this app makes it visible to everyone in {club?.name}.
                    {asset.requires_configuration && (setup ? ` Next, choose “${setup.label}” to finish setup.` : path ? ' Open the app to finish setup.' : ' Additional setup is required.')}</span>
                  </p>
                )}
              </div>
            </>
          )}
        </div>
        <div className="shelf-actions">
          {problem && <div role="alert">{problem} <button onClick={() => void actions.refresh()}>Reload</button></div>}
          {showReceipt ? (
            <>
              <button className="shelf-secondary" onClick={() => { setReceipt(null); resetView(); }}>Manage</button>
              {launch || <button className="shelf-primary" onClick={onClose}>Done <Check size={16} /></button>}
            </>
          ) : confirming ? (
            <>
              <button className="shelf-secondary" disabled={busy} onClick={() => { setConfirming(false); setProblem(''); resetView(); }}>Cancel</button>
              <button className="shelf-danger" disabled={busy} onClick={() => change('remove')}>{removing && loader} Remove app</button>
            </>
          ) : installed && !installing ? (
            <>
              <button className="shelf-secondary" disabled={busy} onClick={onClose}>Done</button>
              {launch}
            </>
          ) : (
            <button className="shelf-primary" disabled={busy} onClick={() => change('install')}>
              {installing ? <>{loader} Installing…</> : 'Add to Club'}
            </button>
          )}
        </div>
        {preview && tour && <FeatureOnboardingModal open onboarding={tour} previewMode accent="152 72% 46%" onClose={() => setPreview(false)} />}
      </SheetContent>
    </Sheet>
  );
}
