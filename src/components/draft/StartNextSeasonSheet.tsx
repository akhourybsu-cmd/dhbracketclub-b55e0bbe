import { useEffect, useId, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { QUERY_TIMEOUT_MS, withTimeout } from '@/lib/asyncGuards';
import { motion } from 'framer-motion';
import { Sparkles, Users2, Swords, Loader2 } from 'lucide-react';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import {
  createSeason,
  type DraftSeason,
} from '@/hooks/useDraftSeasons';
import { useAuth } from '@/contexts/AuthContext';
import { useClub } from '@/contexts/ClubContext';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  previousSeason: DraftSeason | null;
  onCreated: () => void;
}

export function StartNextSeasonSheet(props: Props) {
  const { user, loading: authLoading } = useAuth();
  const { club, loading: clubLoading } = useClub();
  if (!props.open || !user || !club || authLoading || clubLoading) return null;
  return <SeasonLaunch key={JSON.stringify([club.id, user.id, props.previousSeason?.id])} {...props} clubId={club.id} actorId={user.id} />;
}

function SeasonLaunch({ open, onOpenChange, previousSeason, onCreated, clubId, actorId }: Props & { clubId: string; actorId: string }) {
  const initialDrafts = previousSeason?.regular_season_drafts || 12;
  const initialBest = previousSeason?.best_of || Math.min(10, initialDrafts);
  const fields = useId();
  const inFlight = useRef(false);
  const active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const [subtitle, setSubtitle] = useState('');
  const [regularSeasonDrafts, setRegularSeasonDrafts] = useState(String(initialDrafts));
  const [bestOf, setBestOf] = useState(String(initialBest));
  const [busy, setBusy] = useState(false);
  const previousId = previousSeason?.id;
  const preview = useQuery({
    queryKey: ['draft-season-launch', clubId, actorId, previousId],
    gcTime: 0, staleTime: 0, retry: false,
    async queryFn({signal}) {
      const [latest, prior] = await Promise.all([
        withTimeout(supabase.from('draft_seasons').select('season_number').eq('club_id', clubId)
          .order('season_number', {ascending: false, nullsFirst: false}).limit(1).abortSignal(signal), QUERY_TIMEOUT_MS, 'next season number'),
        previousId
          ? withTimeout(supabase.from('draft_seasons').select('commissioner_user_id').eq('club_id', clubId).eq('id', previousId)
            .abortSignal(signal).maybeSingle(), QUERY_TIMEOUT_MS, 'prior commissioner')
          : Promise.resolve({data: null, error: null}),
      ]);
      if (latest.error || prior.error || (previousId && !prior.data)) throw new Error('Couldn’t load the current season.');
      const previousHolder = prior.data?.commissioner_user_id;
      const targets = previousHolder && previousHolder !== actorId ? [actorId, previousHolder] : [actorId];
      const [members, profiles] = await Promise.all([
        withTimeout(supabase.from('club_members').select('user_id').eq('club_id', clubId).in('user_id', targets).abortSignal(signal), QUERY_TIMEOUT_MS, 'commissioner membership'),
        withTimeout(supabase.from('profiles').select('id,display_name').in('id', targets).abortSignal(signal), QUERY_TIMEOUT_MS, 'commissioner profiles'),
      ]);
      if (members.error || profiles.error) throw new Error('Couldn’t check club membership.');
      const eligible = profiles.data?.filter(person => members.data?.some(member => member.user_id === person.id)) ?? [];
      const actor = eligible.find(person => person.id === actorId);
      if (!actor) throw new Error('Current club membership is required to create a season.');
      const commissioner = eligible.find(person => person.id === previousHolder) ?? actor;
      return { commissioner, nextNumber: (latest.data?.[0]?.season_number ?? 0) + 1 };
    },
  });
  const ready = !preview.isFetching && !preview.isError ? preview.data : undefined;
  const newTitle = ready ? `Season ${ready.nextNumber}` : 'New season';
  const isActingCommissioner = ready?.commissioner.id === actorId;

  const handleSubmit = async () => {
    const drafts = Number(regularSeasonDrafts);
    const counted = Number(bestOf);
    if (!Number.isInteger(drafts) || drafts < 1 || drafts > 50 || !Number.isInteger(counted) || counted < 1 || counted > drafts) {
      toast.error('Choose 1–50 drafts and a best-of count no larger than that total.');
      return;
    }

    if (!ready || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      const now = new Date();
      const farFuture = new Date(now);
      farFuture.setFullYear(farFuture.getFullYear() + 1);

      const created = await createSeason({
        clubId,
        startsAt: now.toISOString(),
        endsAt: farFuture.toISOString(),
        subtitle: subtitle.trim() || null,
        regularSeasonDrafts: drafts,
        bestOf: counted,
        commissionerUserId: ready.commissioner.id,
      });

      if (!active.current) return;
      const title = created?.season_number ? `Season ${created.season_number}` : newTitle;
      toast.success(`${title} is live! 🏆`);
      onOpenChange(false);
      onCreated();
    } catch (err: unknown) {
      if (!active.current) return;
      toast.error(err instanceof Error ? err.message : 'Couldn’t start the season. Check the commissioner and try again.');
      void preview.refetch();
    } finally {
      inFlight.current = false;
      if (active.current) setBusy(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={value => { if (!inFlight.current) onOpenChange(value); }}>
      <SheetContent side="bottom" className="rounded-t-3xl p-0 max-h-[92vh] overflow-y-auto">
        <SheetHeader className="px-5 pt-5 pb-3 border-b border-border/30">
          <div className="flex items-center gap-3">
            <div
              className="w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0"
              style={{
                background: 'linear-gradient(135deg, hsl(var(--gold) / 0.22), hsl(var(--gold) / 0.05))',
                border: '1px solid hsl(var(--gold) / 0.3)',
              }}
            >
              <Sparkles className="w-5 h-5" style={{ color: 'hsl(var(--gold))' }} />
            </div>
            <div className="text-left">
              <SheetTitle className="text-[16px] font-extrabold leading-tight">Start a New Season</SheetTitle>
              <SheetDescription className="text-[12px] mt-1">
                {ready ? (isActingCommissioner ? 'You’ll be the commissioner.' : `${ready.commissioner.display_name} will continue as commissioner.`) : 'Set the format and confirm the commissioner.'}
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>

        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="px-5 py-4 space-y-4"
        >
          {/* Auto-assigned title */}
          <div className="space-y-1.5">
            <Label className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground/70">
              Season Title
            </Label>
            <div
              className="h-11 px-3 rounded-md flex items-center text-[14px] font-extrabold tracking-tight"
              style={{
                background: 'hsl(var(--gold) / 0.08)',
                border: '1px solid hsl(var(--gold) / 0.25)',
                color: 'hsl(var(--gold))',
              }}
            >
              {ready ? newTitle : preview.isError ? 'Season preview unavailable' : 'Checking this club…'}
            </div>
            {preview.isError && <div role="alert" className="flex items-center gap-3 text-xs">
              <span>{preview.error.message}</span>
              <button type="button" className="min-h-11 font-bold underline" onClick={() => void preview.refetch()}>Retry preview</button>
            </div>}
          </div>

          {/* Optional subtitle */}
          <div className="space-y-1.5">
            <Label htmlFor={fields + '-subtitle'} className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground/70">
              Subtitle <span className="text-muted-foreground/50 font-bold">(optional)</span>
            </Label>
            <Input
              id={fields + '-subtitle'}
              value={subtitle}
              onChange={e => setSubtitle(e.target.value.slice(0, 60))}
              placeholder="e.g. Rookie Year, Summer Cup"
              className="h-11 text-[14px] font-bold"
              maxLength={60}
            />
            <p className="text-[10px] text-muted-foreground/60">
              Shown as a tagline below the season title.
            </p>
          </div>

          {/* Progression note (no dates — driven by draft count) */}
          <div
            className="rounded-xl p-3 flex items-start gap-2.5"
            style={{ background: 'hsl(var(--muted) / 0.4)', border: '1px solid hsl(var(--border) / 0.5)' }}
          >
            <Sparkles className="w-3.5 h-3.5 mt-0.5 flex-shrink-0 text-muted-foreground" />
            <p className="text-[11px] font-semibold leading-snug text-muted-foreground">
              Once the regular-season draft target is met, the commissioner can start playoffs with at least two ranked players.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1.5">
              <Label htmlFor={fields + '-drafts'} className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground/70 flex items-center gap-1">
                <Users2 className="w-3 h-3" /> Reg. Drafts
              </Label>
              <Input id={fields + '-drafts'}
                type="number"
                min={1}
                max={50}
                value={regularSeasonDrafts}
                onChange={e => setRegularSeasonDrafts(e.target.value)}
                className="h-11 text-[14px] font-bold tabular-nums text-center"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={fields + '-best'} className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground/70 flex items-center gap-1">
                <Swords className="w-3 h-3" /> Best of N (scoring)
              </Label>
              <Input id={fields + '-best'}
                type="number"
                min={1}
                max={50}
                value={bestOf}
                onChange={e => setBestOf(e.target.value)}
                className="h-11 text-[14px] font-bold tabular-nums text-center"
              />
            </div>
          </div>

          <p className="text-[10px] text-muted-foreground/60 leading-relaxed">
            Standings count each player's best <strong>{bestOf}</strong> finishes from their {regularSeasonDrafts} regular-season drafts.
            Up to five seeds advance to the playoffs.
          </p>

          {/* Actions */}
          <div className="flex gap-2 pt-1 pb-2">
            <button
              onClick={() => onOpenChange(false)}
              disabled={busy}
              className="flex-1 h-11 rounded-xl bg-muted/50 text-[12px] font-bold btn-press"
            >
              Cancel
            </button>
            <button
              onClick={handleSubmit}
              disabled={busy || !ready}
              className="flex-[2] h-11 rounded-xl text-[12px] font-extrabold btn-press flex items-center justify-center gap-2"
              style={{
                background: 'linear-gradient(135deg, hsl(var(--gold)), hsl(var(--gold) / 0.85))',
                color: 'hsl(var(--background))',
                boxShadow: '0 6px 18px hsl(var(--gold) / 0.35)',
              }}
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {busy ? 'Starting…' : `Launch ${newTitle}`}
            </button>
          </div>
        </motion.div>
      </SheetContent>
    </Sheet>
  );
}
