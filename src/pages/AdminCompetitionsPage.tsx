import { BarChart3, BookOpen, Bookmark, Brackets, Dumbbell, FlaskConical, Link2, Swords, Trophy } from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { AdminMessage, AdminSectionCard } from '@/components/admin/AdminPrimitives';
import type { AdminTool } from '@/components/admin/adminNavigation';
import { useClub } from '@/contexts/ClubContext';
import { useClubAssets } from '@/hooks/useClubAssets';

export default function AdminCompetitionsPage() {
  const { club, isClubAdmin, isAppAdmin } = useClub();
  const { loading, isInstalled, installedAssetsFailed, refresh } = useClubAssets();
  const games: AdminTool[] = [];
  if (isInstalled('nfl-pickem')) games.push(
    { to: '/pickem/admin', icon: Trophy, label: 'NFL Game Center', description: 'Set seasons, schedules and scoring' },
    { to: '/nfl/admin/crazy-chain', icon: Link2, label: 'Crazy Chain', description: 'Create and settle weekly markets' },
  );
  if (isInstalled('draft-arena')) games.push(
    { to: '/drafts', icon: Bookmark, label: 'Drafts Hub', description: 'Manage drafts and league seasons' },
  );
  if (isInstalled('brackets')) games.push(
    { to: '/brackets', icon: Brackets, label: 'Bracket pools', description: 'Choose a pool to open its tools' },
  );
  if (club && (isClubAdmin || isAppAdmin) && isInstalled('workout-competition')) games.push(
    { to: '/workouts/admin', icon: Dumbbell, label: 'FORGE', description: 'Plan exercises and weekly challenges' },
  );
  if (isInstalled('nexus-defense')) games.push(
    { to: '/nexus/leaderboard', icon: BarChart3, label: 'Nexus Defense records', description: 'Compare survival runs on the leaderboard' },
  );

  const runeTools = isAppAdmin && isInstalled('rune-delve');

  return (
    <AdminLayout title="Competitions" subtitle="Manage campaigns and open tools for games enabled in your club.">
      <div className="space-y-6">
        <section>
          <h2 className="admin-heading">Platform</h2>
          <div className="admin-panel">
            <AdminSectionCard to="/journey/studio" icon={BookOpen} label="Journey Studio" description="Create and publish campaigns" />
          </div>
        </section>
        {loading ? <AdminMessage loading>Checking club games…</AdminMessage>
          : installedAssetsFailed ? <AdminMessage retry={() => void refresh()}>Couldn’t load club games.</AdminMessage>
          : !games.length && !runeTools ? <AdminMessage icon={Trophy}>No additional game tools are available for this club.</AdminMessage>
          : (
            <div className="admin-grid items-start">
              {games.length > 0 && <section>
                <h2 className="admin-heading">Club competitions</h2>
                <div className="admin-panel">
                  {games.map(tool => <AdminSectionCard key={tool.to} {...tool} />)}
                </div>
              </section>}
              {runeTools && <section>
                <h2 className="admin-heading">Rune Delve</h2>
                <div className="admin-panel">
                  <AdminSectionCard to="/rune-delve/analytics" icon={Swords} label="Analytics" description="Review completion rates by level" />
                  <AdminSectionCard to="/rune-delve/simulator" icon={FlaskConical} label="Playtest simulator" description="Simulate a range of levels" />
                  <AdminSectionCard to="/rune-delve/balance" icon={BarChart3} label="Balance report" description="Compare simulations with player results" />
                </div>
              </section>}
            </div>
          )}
      </div>
    </AdminLayout>
  );
}
