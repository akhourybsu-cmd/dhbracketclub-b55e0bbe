import { ArrowLeft, ArrowUpRight, BookOpen, Compass, Feather, Gamepad2, LoaderCircle, Vault, RefreshCw, VenetianMask } from 'lucide-react';
import { Link } from 'react-router-dom';
import nexusEmblem from '@/assets/nexus-emblem.png';
import { DeepClaimMark } from '@/components/deepClaim/DeepClaimMark';
import { DHGamesLogo } from '@/components/games/DHGamesLogo';
import { AfterimageMark } from '@/components/showdown/AfterimageMark';
import { CipherMark } from '@/components/showdown/cipher/CipherMark';
import { useAuth } from '@/contexts/AuthContext';
import { useClub } from '@/contexts/ClubContext';
import { canDiscoverAsset } from '@/types/assets';
import { useClubAssets } from '@/hooks/useClubAssets';
import { visibleLibraryGames } from '@/lib/gameLibraries';
import './dhGamesPage.css';

function Cover({ slug, art }: { slug: string; art?: string }) {
  if (art) return <img src={art} className="dhg-cover-image" loading="lazy" decoding="async" alt="" />;
  switch (slug) {
    case 'nexus-defense':
      return <img src={nexusEmblem} className="dhg-emblem" decoding="async" alt="" />;
    case 'rune-delve':
      return <img src="/images/rune-delve/sanctum.webp" className="dhg-cover-image" decoding="async" alt="" />;
    case 'deep-claim':
      return <DeepClaimMark className="dhg-emblem" decorative />;
    case 'dh-showdown':
      return <div className="dhg-duel"><AfterimageMark /><CipherMark /></div>;
    case 'lockbox':
      return <Vault className="dhg-vault" />;
    case 'readshift':
      return <div className="dhg-masks"><VenetianMask /><VenetianMask /></div>;
    case 'narrative-rpg':
      return <div className="dhg-journal"><BookOpen /><Feather /></div>;
    case 'splendid-journey':
      return <Compass className="dhg-compass" />;
    default:
      return <Gamepad2 className="dhg-emblem" />;
  }
}

function LoadingLibrary() {
  return <p className="dhg-status" role="status"><LoaderCircle aria-hidden="true" /> Loading games…</p>;
}

function ClubGames({ isClubAdmin }: { isClubAdmin: boolean }) {
  const { isInstalled, isVisible, loading, installedAssetsFailed, refresh } = useClubAssets();
  if (loading) return <LoadingLibrary />;
  const games = visibleLibraryGames('/dh-games', slug => isInstalled(slug) && canDiscoverAsset(slug, isVisible(slug), isClubAdmin));
  if (installedAssetsFailed || !games.length) return <div className="dhg-empty">
    <Gamepad2 aria-hidden="true" />
    <h2>{installedAssetsFailed ? 'Couldn’t load your games' : 'No games available'}</h2>
    {installedAssetsFailed ? <p>Check your connection and try again.</p> : <p>Games enabled for your club appear here.</p>}
    <button type="button" onClick={refresh}><RefreshCw aria-hidden="true" size={16} /> Check again</button>
  </div>;
  return <ul className="dhg-grid" aria-label="Games">
    {games.map(game => <li key={game.slug}>
      <Link className="dhg-game" data-game={game.slug} to={game.path}>
        <div className="dhg-cover" aria-hidden="true">
          <Cover {...game} />
          {game.slug === 'vacancy' && <img className="dhg-keys" loading="lazy" src="/vacancy/assets/spare/key-tag.svg" alt="" />}
        </div>
        <div className="dhg-caption"><div><h2>{game.title}{game.slug === 'vacancy' && <span className="sr-only"> · Spare Keys</span>}</h2><p>{game.genre}</p></div><ArrowUpRight aria-hidden="true" /></div>
      </Link>
    </li>)}
  </ul>;
}

export default function DHGamesPage() {
  const { user, loading: authLoading } = useAuth();
  const { club, loading: clubLoading, isClubAdmin } = useClub();
  return <section className="dhg-library" aria-labelledby="dhg-heading">
    <Link to="/compete" className="dhg-back"><ArrowLeft aria-hidden="true" size={16} /> Compete</Link>
    <header className="dhg-header"><div><p>Game library</p><h1 id="dhg-heading">DH Games</h1></div><DHGamesLogo className="dhg-publisher" decorative /></header>
    {authLoading || clubLoading ? <LoadingLibrary /> : club && user ? <ClubGames key={`${club.id}:${user.id}`} isClubAdmin={isClubAdmin} /> : <p className="dhg-status">Select a club to open its library.</p>}
  </section>;
}
