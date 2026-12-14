import { Link, useLocation } from 'react-router-dom';
import { DraftBadge } from './DraftBadge';
import { arenaFormats, getArenaFormat, isArenaSection } from '@/lib/draft/arenaFormat';

export function DraftFormatSelector({ menu, onNavigate }: { menu?: boolean; onNavigate?: () => void } = {}) {
  const { pathname, search } = useLocation();
  const active = getArenaFormat(pathname, search);
  const path = pathname.replace(/\/$/, '');
  const isFormat = !isArenaSection(pathname, search);
  return <nav className={menu ? 'da-drawer-formats' : 'da-format-selector'} aria-label={menu ? 'Switch format' : 'Draft experiences'}>
    {arenaFormats.map(({ id, to, label, detail, menuLabel }) => {
      const selected = active === id && isFormat;
      return <Link key={id} to={to} onClick={onNavigate} replace={path === to && !search}
        aria-label={menu ? menuLabel : label} title={label + ' · ' + detail}
        aria-current={selected ? (path === to || menu ? 'page' : 'location') : undefined}
        className={selected ? 'is-selected' : undefined}>
        <span className="da-format-glyph" aria-hidden="true"><DraftBadge badge={id} /></span>
        <span className="da-format-label"><strong>{label}</strong><small>{detail}</small></span>
      </Link>;
    })}
  </nav>;
}
