import {
  Activity, Bot, Building2, Flag, Inbox, Package, Trophy, Users, Wrench, type LucideIcon,
} from 'lucide-react';
import { adminNavigation } from '@/lib/appNavigation';
import type { useClub } from '@/contexts/ClubContext';

export type AdminTool = {
  to: string;
  label: string;
  description: string;
  icon: LucideIcon;
  ownerOnly?: boolean;
};

const groups: { label: string; tools: AdminTool[] }[] = [
  {
    label: 'People & clubs',
    tools: [
      { to: '/admin/clubs', icon: Building2, label: 'Clubs', description: 'Review applications and member counts', ownerOnly: true },
      { to: '/admin/users', icon: Users, label: 'Users', description: 'Find a profile by display name' },
      { to: '/admin/requests', icon: Inbox, label: 'App requests', description: 'Review ideas and bugs from all clubs' },
    ],
  },
  {
    label: 'Apps & games',
    tools: [
      { to: '/admin/assets', icon: Package, label: 'Asset Catalog', description: 'Set availability and premium status' },
      { to: '/admin/feature-flags', icon: Flag, label: 'Feature Flags', description: 'Check releases and early access' },
      { to: '/admin/competitions', icon: Trophy, label: 'Competitions', description: 'Open game tools and Journey Studio' },
    ],
  },
  {
    label: 'Operations',
    tools: [
      { to: '/admin/audit', icon: Activity, label: 'Audit Log', description: 'Search recent activity' },
      { to: '/admin/diagnostics', icon: Wrench, label: 'Diagnostics', description: 'Check builds and test push notifications' },
    ],
  },
];

/** The same destinations power the overview, desktop navigation and phone sheet. */
export function getAdminNavigation({ club, isPlatformOwner, isAppAdmin, isClubAdmin }: ReturnType<typeof useClub>) {
  const clubTools = adminNavigation(!!club, isClubAdmin, isAppAdmin, isPlatformOwner)
    .flatMap(group => group.items)
    .filter(item => item.path.startsWith('/club/'))
    .map(({ path, label, icon }) => ({ to: path, label, icon }));
  if (clubTools.length) clubTools.push({ to: '/club/ai-usage', icon: Bot, label: 'AI Usage' });

  return {
    groups: groups.map(group => ({
      ...group,
      tools: group.tools.filter(tool => !tool.ownerOnly || isPlatformOwner),
    })),
    clubGroup: club && clubTools.length ? { label: club.name, tools: clubTools } : null,
  };
}
