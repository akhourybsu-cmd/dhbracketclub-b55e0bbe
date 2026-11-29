import { useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, LogOut } from 'lucide-react';
import pickemEmblem from '@/assets/pickem-emblem-small.webp';
import { PickemExitDialog } from './PickemExitDialog';
import { ThemeToggle } from '@/components/ThemeToggle';

export function PickemHUD() {
  const { pathname, search } = useLocation();
  const { weekNumber } = useParams<{ weekNumber?: string }>();
  const navigate = useNavigate();
  const [exitOpen, setExitOpen] = useState(false);
  const exitTrigger = useRef<HTMLButtonElement>(null);
  const path = pathname.replace(/\/$/, '').toLowerCase();
  const isHub = path === '/nfl';
  const onChain = path.startsWith('/nfl/crazy-chain/');
  const onPickem = path.startsWith('/pickem/');
  const parent = onChain ? '/nfl/crazy-chain' : onPickem ? '/pickem' : '/nfl';
  const parentName = onChain ? 'Crazy Chain' : onPickem ? 'Pick’em' : 'NFL Game Center';
  const week = weekNumber ?? (path === '/nfl/crazy-chain' ? new URLSearchParams(search).get('week') : null);

  return (
    <div className="nfl-mast">
      {isHub ? (
        <button ref={exitTrigger} type="button" onClick={() => setExitOpen(true)}
          className="nfl-mast-control" aria-label="Exit NFL Game Center" title="Exit to Compete">
          <LogOut aria-hidden="true" size={18} />
        </button>
      ) : (
        <Link className="nfl-mast-control" to={parent} aria-label={`Back to ${parentName}`} title={`Back to ${parentName}`}>
          <ArrowLeft aria-hidden="true" size={19} />
        </Link>
      )}
      <Link className="nfl-mast-brand" to="/nfl" aria-label="NFL Game Center home">
        <img src={pickemEmblem} alt="" width={40} height={40} />
        <span>NFL <b>Game Center</b></span>
      </Link>
      <div className="nfl-mast-tools">
        {week && /^[1-9]\d?$/.test(week) && <span className="nfl-mast-week" aria-label={`Week ${week}`}>WK {week}</span>}
        <ThemeToggle className="nfl-mast-control" />
      </div>
      {isHub && <PickemExitDialog open={exitOpen} onOpenChange={setExitOpen}
        onCancelFocus={() => exitTrigger.current?.focus()}
        onConfirm={() => navigate('/compete')} />}
    </div>
  );
}
