import { useState, type CSSProperties } from 'react';
import { useQuery } from '@tanstack/react-query';
import * as Dialog from '@radix-ui/react-dialog';
import { ChevronLeft, ChevronRight, Crown, LoaderCircle, RefreshCw, Trophy, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useClub } from '@/contexts/ClubContext';
import type { LibraryGame } from '@/lib/gameLibraries';
import { discArtwork } from './dh1Artwork';
import { discRecords, loadClubStandings } from './clubStandings';
import './dh1Standings.css';

function Ranking({ slug }: { slug: string }) {
  const { user } = useAuth();
  const { club } = useClub();
  const records = useQuery({
    queryKey: ['dh1-standings', club?.id, user?.id, slug],
    enabled: !!club && !!user,
    queryFn: () => loadClubStandings(club!.id, slug),
    retry: false,
    gcTime: 0,
  });
  if (records.isError) return <div className="dh1-rank-state" role="alert">
    Couldn’t load the standings.
    <button type="button" onClick={() => void records.refetch()}><RefreshCw size={16} /> Retry</button>
  </div>;
  if (!records.data) return <div className="dh1-rank-state" role="status"><LoaderCircle size={23} />Loading standings…</div>;
  const { entries, totalMembers } = records.data;
  if (!entries.length) return <div className="dh1-rank-state" role="status">
    <Trophy size={30} />No club records yet
  </div>;
  return <div className="dh1-rank-list" tabIndex={0} role="region" aria-label="Club rankings">
    <ol>
      {entries.map((row, i) => <li key={i} data-me={row.isMe} data-first={row.rank === 1}>
        <span aria-label={'Rank ' + row.rank}>#{row.rank}</span>
        <span>{row.displayName}{row.isMe && <em>You</em>}</span>
        {row.rank === 1 && <Crown size={17} aria-label="Leader" />}
        <strong>{row.score.toLocaleString()}</strong>
      </li>)}
    </ol>
    {totalMembers > entries.length && <p>Showing leaders and nearby ranks · {totalMembers.toLocaleString()} players</p>}
  </div>;
}

function Board({ games, current }: { games: LibraryGame[]; current: LibraryGame }) {
  const [selection, select] = useState(current.slug);
  const game = games.find(g => g.slug === selection) ?? current;
  const index = games.indexOf(game);
  const { image, position, accent } = discArtwork(game.slug);
  const { metric, detail } = discRecords[game.slug];
  const move = (by: number) => select(games[(index + by + games.length) % games.length].slug);

  return <Dialog.Portal>
    <Dialog.Overlay className="dh1-board-shade" />
    <Dialog.Content className="dh1-board" style={{ '--board-accent': accent } as CSSProperties}
      onKeyDown={event => {
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault();
          move(event.key === 'ArrowLeft' ? -1 : 1);
        }
      }}>
      <div className="dh1-board-art" key={'art-' + game.slug} aria-hidden="true">
        <img src={image} alt="" style={{ objectPosition: position }} />
      </div>
      <div className="dh1-board-bar">
        <Dialog.Title><Trophy size={17} />Club standings</Dialog.Title>
        <Dialog.Close aria-label="Close standings"><X size={20} /></Dialog.Close>
      </div>
      <div className="dh1-board-switch">
        {games.length > 1 && <button type="button" aria-label="Previous leaderboard" onClick={() => move(-1)}><ChevronLeft /></button>}
        <div aria-live="polite"><h3>{game.title}</h3><b>{metric}</b></div>
        {games.length > 1 && <button type="button" aria-label="Next leaderboard" onClick={() => move(1)}><ChevronRight /></button>}
      </div>
      <Dialog.Description>{detail}</Dialog.Description>
      <Ranking key={game.slug} slug={game.slug} />
    </Dialog.Content>
  </Dialog.Portal>;
}

export function DH1Standings({ games, current, open, onOpenChange }: {
  games: LibraryGame[]; current: LibraryGame; open: boolean; onOpenChange: (value: boolean) => void;
}) {
  return <Dialog.Root open={open} onOpenChange={onOpenChange}>
    <Dialog.Trigger asChild>
      <button type="button" className="dh1-icon" aria-label="Club standings" title="Club standings">
        <Trophy aria-hidden="true" />
      </button>
    </Dialog.Trigger>
    {open && <Board games={games} current={current} />}
  </Dialog.Root>;
}
