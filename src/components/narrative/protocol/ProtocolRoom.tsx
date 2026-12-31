import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Edition } from './Edition';
import type { Input } from '../../../../supabase/functions/flamingo-director/engine.ts';
import type { View } from './types';

type Options = {
  campaign: string;
  back: () => void;
  classic: () => void;
  members?: () => void;
  existing: string[];
};
export default function ProtocolRoom(opts: Options) {
  const [v, set] = useState<View>();
  const [error, setError] = useState('');
  const [notice, message] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const revision = useRef(0);
  const book = useRef<View['chapters']>([]);
  const run = useCallback(
    async (action: Input = { type: 'view' }) => {
      if (lock.current) {
        if (action.type !== 'view')
          setError('Refreshing the scene. Your draft is here. Try again in a moment.');
        return false;
      }
      lock.current = true;
      const saving = action.type !== 'view';
      if (saving) {
        setBusy(true);
        message('');
      }
      try {
        const { data, error } = await supabase.functions.invoke('flamingo-director', {
          body: { campaign: opts.campaign, rev: revision.current, bookSize: book.current.length, action },
        });
        if (error || !data?.view) {
          const result = await error?.context?.json?.().catch(() => null);
          if (error?.context?.status === 403 || error?.context?.status === 401) {
            set(undefined);
            book.current = [];
          }
          setError(
            result?.error ||
              'Could not reach the director. Refresh to check your last action, or open the original table.',
          );
          return false;
        }
        revision.current = data.view.rev;
        book.current = data.view.chapters ?? book.current;
        set({ ...data.view, chapters: book.current });
        setError('');
        if (data.notice) message(data.notice);
        return true;
      } catch {
        setError('Connection lost. Refresh before sending again.');
        return false;
      } finally {
        lock.current = false;
        if (saving) setBusy(false);
      }
    },
    [opts.campaign],
  );
  useEffect(() => {
    void run();
    const poll = () => {
      if (!document.hidden) void run();
    };
    const timer = setInterval(poll, 20000);
    document.addEventListener('visibilitychange', poll);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', poll);
    };
  }, [run]);
  const auto = useRef('');
  useEffect(() => {
    // Resume a saved cross-cut when the other group has answered. Never
    // auto-retry failed calls or generate text just because someone reads.
    const due = v?.threads.find(
      (t) =>
        t.pending?.canRetry &&
        t.pending.mine &&
        !t.pending.failed &&
        !t.pending.working &&
        t.focus === v.mine,
    );
    if (!due || busy || !v.active || auto.current === due.ticket) return;
    auto.current = due.ticket;
    void run({ type: 'retry', ticket: due.ticket });
  }, [v, busy, run]);
  if (!v)
    return (
      <section className="fp-room">
        <div className="fp-page fp-stack">
          <h2>The Flamingo Protocol</h2>
          <p role="status">{error || 'Opening the story…'}</p>
          {error && <button onClick={() => run()}>Retry</button>}
          <button onClick={opts.classic}>Original table</button>
          <button onClick={opts.back}>All campaigns</button>
        </div>
      </section>
    );
  return (
    <Edition
      {...opts}
      v={v}
      busy={busy}
      act={run}
      notice={error || notice}
      dismiss={() => {
        message('');
        setError('');
      }}
      refresh={() => run()}
    />
  );
}
