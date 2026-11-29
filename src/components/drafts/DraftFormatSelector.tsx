import { Link, useLocation } from 'react-router-dom';
import { LayoutGrid, Radio, Swords } from 'lucide-react';
import { getArenaFormat } from '@/lib/draft/arenaFormat';

const formats = [
  { id: 'classic', to: '/drafts', label: 'Classic', detail: 'Snake draft', icon: Swords },
  { id: 'lineup', to: '/drafts/lineup', label: 'Lineup', detail: 'Roster slots', icon: LayoutGrid },
  { id: 'live', to: '/drafts/live', label: 'LIVE', detail: 'Hosted event', icon: Radio },
] as const;

export function DraftFormatSelector() {
  const { pathname, search } = useLocation();
  const active = getArenaFormat(pathname, search);
  const path = pathname.replace(/\/$/, '');
  const tab = new URLSearchParams(search).get('tab');
  const isFormat = !path.startsWith('/drafts/seasons') && !(path === '/drafts' && ['season', 'stats'].includes(tab ?? ''));
  return <nav className="da-format-selector" aria-label="Draft experiences">
    {formats.map(({ id, to, label, detail, icon: Icon }) => {
      const selected = active === id && isFormat;
      return <Link key={id} to={to} aria-label={label} title={label + ' · ' + detail}
        aria-current={selected ? (path === to ? 'page' : 'location') : undefined}
        className={selected ? 'is-selected' : undefined}>
        <span className="da-format-glyph" aria-hidden="true"><Icon size={18} strokeWidth={1.9} /></span>
        <span className="da-format-label"><strong>{label}</strong><small>{detail}</small></span>
      </Link>;
    })}
  </nav>;
}
