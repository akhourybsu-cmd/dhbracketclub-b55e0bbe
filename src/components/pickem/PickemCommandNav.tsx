import { Link, useLocation } from 'react-router-dom';
import { BookOpen, Check, ChevronDown, Ellipsis, History, LayoutDashboard, ListChecks, Shield, Trophy, Zap } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { usePickemAdmin } from '@/hooks/usePickem';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

interface Destination {
  to: string;
  label: string;
  icon: LucideIcon;
}

const primary: Destination[] = [
  { to: '/nfl', label: 'Center', icon: LayoutDashboard },
  { to: '/pickem', label: 'Pick’em', icon: ListChecks },
  { to: '/nfl/crazy-chain', label: 'Crazy Chain', icon: Zap },
];

const pickem: Destination[] = [
  { to: '/pickem/standings', label: 'Standings', icon: Trophy },
  { to: '/pickem/history', label: 'Pick history', icon: History },
  { to: '/pickem/rules', label: 'Playbook', icon: BookOpen },
];

const chain: Destination[] = [
  { to: '/nfl/crazy-chain/leaderboard', label: 'Chain leaders', icon: Trophy },
  { to: '/nfl/crazy-chain/history', label: 'Chain history', icon: History },
];

const controls: Destination[] = [
  { to: '/pickem/admin', label: 'Pick’em controls', icon: Shield },
  { to: '/nfl/admin/crazy-chain', label: 'Crazy Chain controls', icon: Shield },
];

export function PickemCommandNav() {
  const path = useLocation().pathname.toLowerCase().replace(/\/$/, '');
  const { isAdmin } = usePickemAdmin();
  const primaryPath = path.startsWith('/pickem/week/') ? '/pickem' : path;
  const secondary = [...pickem, ...chain, ...controls].find(item => item.to === path);

  function menuLinks(items: Destination[]) {
    return items.map(({ to, label, icon: Icon }) => (
      <DropdownMenuItem asChild key={to}>
        <Link to={to} aria-current={path === to ? 'page' : undefined} className="nfl-menu-link">
          <Icon aria-hidden="true" /><span>{label}</span>{path === to && <Check aria-hidden="true" />}
        </Link>
      </DropdownMenuItem>
    ));
  }

  return (
    <nav className="nfl-game-nav" aria-label="NFL Game Center">
      {primary.map(({ to, label, icon: Icon }) => (
        <Link key={to} to={to} className="nfl-rail-link" data-current={primaryPath === to || undefined}
          aria-current={path === to ? 'page' : primaryPath === to ? 'location' : undefined}>
          <Icon aria-hidden="true" /><span>{label}</span>
        </Link>
      ))}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <button type="button" className="nfl-rail-link nfl-rail-more" data-current={!!secondary || undefined}
            aria-label={secondary ? `More NFL destinations, current page: ${secondary.label}` : 'More NFL destinations'}>
            <Ellipsis aria-hidden="true" /><span>More</span><ChevronDown className="nfl-more-chevron" aria-hidden="true" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" sideOffset={6} collisionPadding={12} className="nfl-shell-menu">
          <DropdownMenuLabel>Pick’em</DropdownMenuLabel>
          {menuLinks(pickem)}
          <DropdownMenuSeparator />
          <DropdownMenuLabel>Crazy Chain</DropdownMenuLabel>
          {menuLinks(chain)}
          {isAdmin && <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>Commissioner</DropdownMenuLabel>
            {menuLinks(controls)}
          </>}
        </DropdownMenuContent>
      </DropdownMenu>
    </nav>
  );
}
