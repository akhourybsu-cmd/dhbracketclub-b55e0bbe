import { useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { QUERY_TIMEOUT_MS, withTimeout } from '@/lib/asyncGuards';
import { Check, Hash, Loader2, MessageCircle, Share2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useClub } from '@/contexts/ClubContext';
import { Button } from '@/components/ui/button';
import { ChatBottomSheet } from '@/components/chat/ChatBottomSheet';
import { buildPickemShareMessage } from '@/lib/pickemShare';

interface PickemChatShareSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  weekId: string;
  weekNumber: number;
  weekLabel: string;
  pickedCount: number;
  totalGames: number;
  nativeText: string;
  chatInstalled: boolean;
}

export function PickemChatShareSheet(props: PickemChatShareSheetProps) {
  const { user } = useAuth();
  const { club, isClubAdmin } = useClub();
  const navigate = useNavigate();
  const [preferredId, setSelectedId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const inFlight = useRef(false);
  const channelQuery = useQuery({
    queryKey: ['nfl-share-channels', club?.id, user?.id, isClubAdmin],
    enabled: props.open && props.chatInstalled && !!club && !!user,
    staleTime: 30_000,
    queryFn: async ({ signal }) => {
      const { data, error } = await withTimeout(supabase.from('channels').select('id,name,channel_type,post_permission')
        .eq('club_id', club!.id).is('archived_at', null).order('position').abortSignal(signal), QUERY_TIMEOUT_MS, 'NFL chat channels');
      if (error) throw error;
      return (data ?? []).filter(channel => isClubAdmin || (channel.channel_type !== 'admin_only' && channel.post_permission === 'all'));
    },
  });
  const channels = channelQuery.data ?? [];
  const selectedId = channels.find(channel => channel.id === preferredId)?.id ?? channels[0]?.id;

  const message = useMemo(() => buildPickemShareMessage({
    origin: 'https://dryhorse.app',
    weekId: props.weekId,
    weekNumber: props.weekNumber,
    weekLabel: props.weekLabel,
    pickedCount: props.pickedCount,
    totalGames: props.totalGames,
  }), [props.pickedCount, props.totalGames, props.weekId, props.weekLabel, props.weekNumber]);

  const shareToChat = async () => {
    if (!user || !club || !selectedId || inFlight.current) return;
    inFlight.current = true;
    setSending(true);
    try {
      const { data, error } = await supabase.from('messages').insert({
        club_id: club.id, channel_id: selectedId, user_id: user.id, content: message,
      }).select('id, channel_id, user_id, content').single();
      if (error || !data) throw new Error(error?.message || 'Could not share picks');
      void supabase.functions.invoke('send-push-notification', { body: { record: data } }).catch(() => {});
      props.onOpenChange(false);
      navigate(`/chat?channel=${encodeURIComponent(selectedId)}&message=${encodeURIComponent(data.id)}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not share picks');
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  };

  const shareElsewhere = async () => {
    try {
      if (navigator.share) await navigator.share({ title: `${props.weekLabel} Pick’em`, text: props.nativeText });
      else {
        await navigator.clipboard.writeText(props.nativeText);
        toast.success('Pick card copied');
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) toast.error('Could not share this card');
    }
  };

  return (
    <ChatBottomSheet open={props.open} onOpenChange={props.onOpenChange} title="Share your pick card" description={`${props.weekLabel} · ${props.pickedCount}/${props.totalGames} picks`} mobileOnly={false} className="sm:left-1/2 sm:right-auto sm:w-[420px] sm:-translate-x-1/2 sm:rounded-t-2xl">
      <div className="space-y-3">
        {props.chatInstalled && (
          <section>
            <p className="mb-2 px-1 text-[10px] font-extrabold uppercase text-muted-foreground">DH Chat</p>
            {channelQuery.isLoading ? (
              <div className="flex h-20 items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>
            ) : channelQuery.isError ? (
              <div role="alert" className="flex items-center justify-between gap-2 text-sm">Couldn’t load your channels.
                <Button type="button" variant="outline" onClick={() => void channelQuery.refetch()}>Retry</Button>
              </div>
            ) : channels.length > 0 ? (
              <div className="max-h-56 space-y-1 overflow-y-auto">
                {channels.map(channel => (
                  <Button key={channel.id} type="button" variant="ghost" aria-pressed={channel.id === selectedId} onClick={() => setSelectedId(channel.id)} className="h-12 w-full justify-start px-3">
                    <Hash className="h-4 w-4 text-primary" />
                    <span className="min-w-0 flex-1 truncate text-left">{channel.name}</span>
                    {selectedId === channel.id && <Check className="h-4 w-4 text-primary" />}
                  </Button>
                ))}
              </div>
            ) : <p className="rounded-lg bg-muted/30 p-3 text-sm text-muted-foreground">No channels are available for posting.</p>}
            <Button type="button" onClick={shareToChat} disabled={!selectedId || sending || channelQuery.isLoading || channelQuery.isError} className="mt-2 w-full">
              {sending ? <Loader2 className="animate-spin" /> : <MessageCircle />}
              Share to selected chat
            </Button>
          </section>
        )}
        <Button type="button" variant="outline" onClick={shareElsewhere} className="w-full">
          <Share2 /> Share another way
        </Button>
      </div>
    </ChatBottomSheet>
  );
}