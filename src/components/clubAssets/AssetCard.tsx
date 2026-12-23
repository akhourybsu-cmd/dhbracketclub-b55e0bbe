import { Check, ChevronRight, Crown, EyeOff, Pause } from 'lucide-react';
import type { InstalledAsset } from '@/types/assets';
import { AssetArtwork } from './AssetArtwork';
import { installationStatus, type Listing } from './catalog';

interface Props {
  listing: Listing;
  installed?: InstalledAsset;
  onSelect: (button: HTMLButtonElement) => void;
}

export function AssetCard({ listing, installed, onSelect }: Props) {
  const { asset, name, short } = listing;
  const status = installed && installationStatus(installed);
  const StatusIcon = status === 'Hidden' ? EyeOff : status === 'Live' ? Check : Pause;
  return (
    <article className="shelf-card">
      <div className="shelf-art">
        <AssetArtwork asset={asset} />
        {asset.is_premium && <span className="shelf-pro"><Crown size={13} /> Pro</span>}
      </div>
      <h3>{name}</h3>
      <p>{short}</p>
      <div className="shelf-footer">
        {status && <span data-status={status}><StatusIcon size={13} />{status}</span>}
        <button
          type="button"
          aria-haspopup="dialog"
          aria-label={`${installed ? 'Manage' : 'Preview'} ${name}`}
          onClick={event => onSelect(event.currentTarget)}
        >
          {installed ? 'Manage' : 'View app'} <ChevronRight size={15} />
        </button>
      </div>
    </article>
  );
}
