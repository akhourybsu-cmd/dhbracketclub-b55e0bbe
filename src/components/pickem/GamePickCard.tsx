import { Check, CheckCheck, LoaderCircle, LockKeyhole, RotateCcw, Users, X } from 'lucide-react';
import { format } from 'date-fns';
import { useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { TeamLogo } from './TeamLogo';
import { effectivePickDeadline, isGameLocked, type NflGame, type NflPick, type NflPickInsight, type NflTeamRecord } from '@/hooks/usePickem';
import './weeklyPicks.css';

type Attempt = { teamId: string; removing: boolean };
type Interaction = Attempt & { phase: 'pending' | 'saved' | 'failed' };
type Props = {
  game: NflGame;
  pick?: NflPick;
  onPick: (teamId: string, removing: boolean) => Promise<void>;
  unavailable?: boolean;
  records?: Map<string, NflTeamRecord>;
  insight?: NflPickInsight;
};

function TeamRecordRow({ record }: { record?: NflTeamRecord }) {
  if (!record) return null;
  const form = Array.from((record.recent_form || '').slice(0, 5));
  return <span className="nfl-side-record">
    {record.wins}-{record.losses}{record.ties ? `-${record.ties}` : ''}
    {form.length > 0 && <span className="nfl-recent-form" aria-label={`Recent form: ${form.join(', ')}`}>
      {form.map((result, i) => <i key={i} data-result={result} />)}
    </span>}
  </span>;
}

export function GamePickCard({ game, pick, onPick, unavailable, records, insight }: Props) {
  const busy = useRef(false);
  const [interaction, setInteraction] = useState<Interaction | null>(null);
  const locked = isGameLocked(game);
  const isFinal = game.status === 'final';
  const isLive = game.status === 'live';
  const pending = interaction?.phase === 'pending';
  const selectedId = pick?.picked_team_id;
  const teamLabel = (id: string) => id === game.away_team_id ? game.away_team?.abbr || 'Away' : game.home_team?.abbr || 'Home';
  const matchesSavedPick = interaction && (interaction.removing ? !selectedId : selectedId === interaction.teamId);
  const receipt = interaction?.phase === 'saved' && matchesSavedPick;
  const unconfirmed = interaction?.phase === 'failed' && (unavailable || !matchesSavedPick);
  const cutoff = effectivePickDeadline(game);
  const time = `${format(new Date(game.kickoff_at), 'EEE, MMM d')} · ${format(new Date(game.kickoff_at), 'h:mm a')}`;

  async function choose(attempt: Attempt) {
    if (busy.current || unavailable || isGameLocked(game)) return;
    busy.current = true;
    setInteraction({ ...attempt, phase: 'pending' });
    try {
      await onPick(attempt.teamId, attempt.removing);
      setInteraction({ ...attempt, phase: 'saved' });
    } catch {
      setInteraction({ ...attempt, phase: 'failed' });
    } finally {
      busy.current = false;
    }
  }

  return <article className="nfl-pick-match" aria-label={`${teamLabel(game.away_team_id)} at ${teamLabel(game.home_team_id)}`}>
    <header className="nfl-pick-match-header">
      <time dateTime={game.kickoff_at}>{time}</time>
      <span className="nfl-match-state" data-state={isLive ? 'live' : locked ? 'locked' : 'open'}>
        {locked && !isLive && !isFinal && <LockKeyhole size={11} aria-hidden="true" />}
        {isFinal ? 'Final' : isLive ? 'Live' : locked ? 'Picks locked' : 'Open'}
      </span>
    </header>
    <div className="nfl-pick-sides">
      {(['away', 'home'] as const).map(side => {
        const team = game[`${side}_team`];
        const teamId = game[`${side}_team_id`];
        const score = game[`${side}_score`];
        const selected = selectedId === teamId;
        const savingHere = pending && interaction.teamId === teamId;
        const scored = selected && isFinal && pick?.is_correct != null;
        const pct = insight?.total_picks ? Math.round(((insight.team_counts[teamId] || 0) / insight.total_picks) * 100) : null;
        return <button key={side} type="button" aria-pressed={selected} aria-busy={savingHere || undefined}
          aria-label={`Pick ${team?.city || ''} ${team?.name || teamLabel(teamId)}${selected ? ' (selected)' : ''}`.trim()}
          disabled={!!unavailable || locked || pending}
          className={cn('nfl-team-pick nfl-side-choice', selected && 'is-selected', savingHere && 'is-pending', receipt && selected && 'is-confirmed', scored && (pick.is_correct ? 'is-correct' : 'is-missed'))}
          onClick={event => { if (event.detail <= 1) void choose({ teamId, removing: selected }); }}>
          <span className="nfl-team-crest"><TeamLogo team={team} size={38} /></span>
          <span className="nfl-team-caption"><small>{side}</small><strong>{teamLabel(teamId)}</strong><span>{team?.name}</span>
            <TeamRecordRow record={records?.get(teamId)} />
            {pct != null && <span className="nfl-club-pct"><Users size={10} aria-hidden="true" /> {pct}% of club</span>}
          </span>
          {(isLive || isFinal) && score != null && <b className="nfl-game-score">{score}</b>}
          {(selected || savingHere) && <span className="nfl-pick-seal" aria-hidden="true">{savingHere ? <LoaderCircle /> : scored && !pick.is_correct ? <X /> : <Check />}</span>}
        </button>;
      })}
    </div>
    <footer className="nfl-pick-receipt">
      <span role="status" aria-live="polite" aria-atomic="true" className="nfl-pick-status">
        {pending ? <>{interaction.removing ? 'Removing' : 'Saving'} {teamLabel(interaction.teamId)}…</>
          : unconfirmed ? <>Couldn’t confirm the {interaction.removing ? 'removal' : 'pick'}.</>
          : selectedId ? <><CheckCheck size={14} aria-hidden="true" /> Your pick · {teamLabel(selectedId)}{isFinal && pick?.is_correct != null ? (pick.is_correct ? ' · Correct' : ' · Missed') : ''}</>
          : matchesSavedPick && interaction.removing ? 'Pick removed' : locked ? 'No pick' : 'Choose a team'}
      </span>
      {unconfirmed && !locked && !unavailable
        ? <button type="button" className="nfl-pick-retry" onClick={() => void choose(interaction)}><RotateCcw size={12} /> Retry</button>
        : !locked && Number.isFinite(cutoff) && <time dateTime={new Date(cutoff).toISOString()}>Pick by {format(cutoff, 'EEE h:mm a')}</time>}
    </footer>
  </article>;
}
