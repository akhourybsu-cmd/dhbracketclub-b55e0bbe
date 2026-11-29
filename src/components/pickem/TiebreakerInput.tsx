import { useId, useRef, useState, type FormEvent } from 'react';
import { Star, Lock } from 'lucide-react';
import { format } from 'date-fns';
import { Input } from '@/components/ui/input';
import { TeamLogo } from './TeamLogo';
import type { NflGame } from '@/hooks/usePickem';

type Props = {
  game?: NflGame;
  predicted?: number | null;
  actual?: number | null;
  onChange: (value: number) => Promise<void>;
  unavailable?: boolean;
  locked?: boolean;
};

export function TiebreakerInput({ game, predicted, actual, onChange, unavailable, locked = false }: Props) {
  const fieldId = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);
  const value = draft ?? (predicted?.toString() || '');
  const points = Number(value);
  const valid = /^\d{1,3}$/.test(value) && points <= 200;

  const unconfirmed = failed && points !== predicted;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!valid || points === predicted || busy.current || locked || unavailable) return;
    busy.current = true;
    setSaving(true);
    setFailed(false);
    try {
      await onChange(points);
      setDraft(null);
    } catch {
      setFailed(true);
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  if (!game) return null;

  return (
    <div className="nfl-tiebreaker relative overflow-hidden p-4 mt-1">
      <div className="nfl-surface-rule" />

      <div className="flex items-center gap-1.5 mb-3">
        <Star className="w-3.5 h-3.5 text-gold fill-gold" />
        <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-gold">Tiebreaker</p>
        {locked && <Lock className="w-3 h-3 text-muted-foreground ml-auto" />}
      </div>

      <div className="flex items-center gap-2 mb-3 p-2 rounded-xl bg-background/40">
        <TeamLogo team={game.away_team} size={26} />
        <span className="text-[12px] font-extrabold">{game.away_team?.abbr}</span>
        <span className="text-[9px] font-extrabold tracking-wider text-muted-foreground/60">VS</span>
        <TeamLogo team={game.home_team} size={26} />
        <span className="text-[12px] font-extrabold">{game.home_team?.abbr}</span>
        <span className="text-[10px] text-muted-foreground/70 ml-auto">
          {format(new Date(game.kickoff_at), 'EEE h:mm a')}
        </span>
      </div>

      <form onSubmit={submit}>
        <label htmlFor={fieldId} className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted-foreground/80 block mb-1.5">
          Predict total combined points
        </label>
        <div className="flex gap-2">
          <Input
            id={fieldId}
            type="number"
            inputMode="numeric"
            min={0}
            max={200}
            value={value}
            disabled={locked || unavailable || saving}
            placeholder="e.g. 47"
            onChange={(event) => {
              setDraft(event.target.value);
              setFailed(false);
            }}
            className="text-base font-extrabold h-11 tabular-nums"
          />
          {!locked && <button type="submit" disabled={!valid || points === predicted || unavailable || saving}
            className="min-h-11 rounded-lg border border-border px-4 text-sm font-bold disabled:opacity-50">
            {saving ? 'Saving…' : unconfirmed ? 'Retry' : 'Save'}
          </button>}
        </div>
        {unconfirmed && <p role="alert" className="mt-2 text-xs">Couldn’t confirm your tiebreaker. Try again.</p>}
        {draft && !valid && <p className="mt-2 text-xs">Enter a whole number from 0 to 200.</p>}
      </form>
      {actual != null && (
        <p className="text-[11px] mt-2 text-muted-foreground">
          Actual total: <span className="font-extrabold text-foreground tabular-nums">{actual}</span>
          {predicted != null && <> · Off by <span className="font-extrabold tabular-nums">{Math.abs(actual - predicted)}</span></>}
        </p>
      )}
      {actual == null && predicted != null && (
        <p role="status" className="text-[10px] mt-2 font-bold text-success">Saved · {predicted} total points</p>
      )}
    </div>
  );
}
