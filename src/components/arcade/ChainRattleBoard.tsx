import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  easternDay,
  loadChainBoard,
  retryPendingChainSaves,
  type ChainOwner,
  type ChainReceipt,
} from '@/lib/arcade/chainRattleClient';
import { CHAIN_RULESET } from '../../../supabase/functions/_shared/arcade/chainRattle';
import { scrollArcadeBoard } from './boardKeys';
import './chainRattleStandings.css';

const dateLabel = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});
function courseLabel(day: string) {
  const date = new Date(`${day}T12:00:00Z`);
  return Number.isFinite(date.getTime()) ? dateLabel.format(date) : '';
}

export function ChainRattleBoard({
  owner,
  challengeId,
}: {
  owner: ChainOwner;
  challengeId?: string;
}) {
  const [day, setDay] = useState(easternDay);
  const { clubId, userId } = owner;
  const client = useQueryClient();
  useEffect(() => {
    let active = true;
    void retryPendingChainSaves({ clubId, userId })
      .then((verified) => {
        if (active && verified) {
          void client.invalidateQueries({
            queryKey: ['arcade-board', userId, clubId, 'chain-rattle', CHAIN_RULESET],
          });
        }
      })
      .catch(() => {
        /* A pending receipt remains recoverable on the next connection. */
      });
    return () => {
      active = false;
    };
  }, [client, clubId, userId]);
  useEffect(() => {
    if (challengeId) return;
    const update = () => setDay(easternDay());
    const interval = window.setInterval(update, 30000);
    window.addEventListener('focus', update);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', update);
    };
  }, [challengeId]);
  const board = useQuery({
    queryKey: ['arcade-board', userId, clubId, 'chain-rattle', CHAIN_RULESET, challengeId ?? day],
    queryFn: () => loadChainBoard({ clubId, userId }, challengeId),
    enabled: Boolean(clubId && userId),
    retry: false,
    refetchOnMount: 'always',
  });

  const entries = board.data?.entries || [];
  return (
    <section className="chain-scorecard" aria-label="Daily standings">
      <header>
        <strong>
          Daily ·{' '}
          <time dateTime={board.data?.courseDate ?? day}>
            {courseLabel(board.data?.courseDate ?? day)}
          </time>
        </strong>
        {board.data && (
          <span>
            {board.data.totalMembers} {board.data.totalMembers === 1 ? 'member' : 'members'}
          </span>
        )}
      </header>
      {board.isError ? (
        <div role="status">
          <p>Couldn’t load this scorecard.</p>
          <button type="button" onClick={() => void board.refetch()}>
            Try again
          </button>
        </div>
      ) : !board.data ? (
        <p role="status">
          {board.fetchStatus === 'paused'
            ? 'Connect to view the club scorecard.'
            : 'Reading scorecard…'}
        </p>
      ) : !entries.length ? (
        <p>No scores yet. Finish a Daily run to set the first mark.</p>
      ) : (
        <div
          className="chain-scorecard-scroll"
          role="region"
          aria-label="Club rankings"
          tabIndex={0}
          data-arcade-scroll=""
          onKeyDown={scrollArcadeBoard}
        >
          <table>
            <thead>
              <tr>
                <th scope="col">Rank</th>
                <th scope="col">Member</th>
                <th scope="col">Baskets</th>
                <th scope="col">Aces</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((row) => (
                <tr key={row.rank} data-member={row.isMe || undefined}>
                  <td>#{row.rank}</td>
                  <th scope="row">
                    {row.displayName}
                    {row.isMe && <small> You</small>}
                  </th>
                  <td>{row.baskets}</td>
                  <td>{row.aces}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function ChainReceiptSummary({ receipt }: { receipt: ChainReceipt }) {
  const movement = receipt.rankChange;
  return (
    <div className="chain-receipt" role="status" aria-label="Verified daily result">
      <strong>Club #{receipt.rank}</strong>
      <span>
        {receipt.isPersonalBest
          ? 'New personal best'
          : `Best · ${receipt.personalBest.baskets} baskets / ${receipt.personalBest.aces} aces`}
      </span>
      {movement != null && movement !== 0 && (
        <small>
          {movement > 0 ? 'Up' : 'Down'} {Math.abs(movement)}{' '}
          {Math.abs(movement) === 1 ? 'place' : 'places'}
        </small>
      )}
    </div>
  );
}
