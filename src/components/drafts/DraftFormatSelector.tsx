import { NavLink } from 'react-router-dom';
import { LayoutGrid, Radio, Swords } from 'lucide-react';

const formats = [
  { to: '/drafts', label: 'Classic', detail: 'Snake draft', icon: Swords },
  { to: '/drafts/lineup', label: 'Lineup', detail: 'Roster slots', icon: LayoutGrid },
  { to: '/drafts/live', label: 'LIVE', detail: 'Hosted event', icon: Radio },
] as const;

/** Shared entrances; each format keeps its own room discovery and setup. */
export function DraftFormatSelector() {
  return <nav className="da-format-selector" aria-label="Draft experiences">
    {formats.map(({ to, label, detail, icon: Icon }) => <NavLink key={to} to={to} end
      aria-label={label} aria-describedby={`draft-format-${label}`}
      className={({ isActive }) => isActive ? 'is-selected' : undefined}>
      <span className="da-format-glyph" aria-hidden="true"><Icon size={17} strokeWidth={2} /></span>
      <span className="da-format-label"><strong>{label}</strong><small id={`draft-format-${label}`}>{detail}</small></span>
    </NavLink>)}
  </nav>;
}
