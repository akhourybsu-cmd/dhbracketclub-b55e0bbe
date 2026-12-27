import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { QUERY_TIMEOUT_MS, withTimeout } from '@/lib/asyncGuards';

type Reply = {
  playerId?: string;
  revision?: number;
  state?: unknown;
  error?: string;
  code?: string;
};

function isReply(value: unknown): value is Reply {
  return !!value && typeof value === 'object'
    && ('state' in value || ('error' in value && typeof value.error === 'string'));
}

/** Connect the club's game frame to the authenticated state service. */
export function attachVacancyBridge(
  iframe: HTMLIFrameElement,
  clubId: string,
  memberId: string,
  onFirstContact?: () => void,
  onExit?: () => void,
): () => void {
  const origin = window.location.origin;
  let mounted = true;

  async function onMessage(event: MessageEvent) {
    const frame = iframe.contentWindow;
    if (event.origin !== origin || !frame || event.source !== frame) return;
    const message = event.data;
    if (!message || typeof message !== 'object' || message.source !== 'vacancy-client') return;
    // Navigation has a fixed destination and never becomes a colony request.
    if (message.op === 'exit') {
      onExit?.();
      return;
    }
    if (typeof message.id !== 'string' || message.id.length > 80) return;
    if (message.op !== 'load' && message.op !== 'act') return;
    onFirstContact?.();
    onFirstContact = undefined;

    let reply: Reply;
    try {
      const { data: auth, error: sessionError } = await withTimeout(supabase.auth.getSession(), QUERY_TIMEOUT_MS, 'Vacancy session');
      if (!mounted || iframe.contentWindow !== frame) return;
      // Supabase returns a null session on a failed token refresh. A
      // connection outage must not clear the game's pending save receipt.
      if (isAuthRetryableFetchError(sessionError)) throw sessionError;
      if (auth.session?.user.id !== memberId) {
        if (mounted) frame.postMessage({source:'vacancy-host', id:message.id, code:'sign_in', error:'Reopen Vacancy with your current account.'}, origin);
        return;
      }
      const { data, error } = await supabase.functions.invoke('vacancy-state', {
        body: { clubId, memberId, op: message.op, id: message.id, action: message.action },
        timeout: QUERY_TIMEOUT_MS,
      });
      if (error) {
        const response = error.context;
        let detail: unknown;
        if (response instanceof Response) {
          try { detail = await response.json(); } catch { /* Some gateways return plain text. */ }
        }
        if (response instanceof Response && response.status === 401) {
          reply = { error: 'Sign in to DH Club again to reopen the motel.', code: 'sign_in' };
        } else {
          reply = isReply(detail) && detail.error
            ? { error: detail.error, code: detail.code ?? 'unavailable' }
            : { error: 'Could not reach the motel. Check your connection and try again.', code: 'unavailable' };
        }
      } else if (isReply(data) && data.state && data.playerId === memberId) {
        reply = { playerId: data.playerId, revision: data.revision, state: data.state };
      } else {
        reply = { error: 'The colony returned an unreadable game state.', code: 'invalid_state' };
      }
    } catch {
      reply = { error: 'Could not reach the shared colony. Try again when you are connected.', code: 'unavailable' };
    }
    if (mounted && iframe.contentWindow === frame) frame.postMessage({ ...reply, source: 'vacancy-host', id: message.id }, origin);
  }

  window.addEventListener('message', onMessage);
  return () => {
    mounted = false;
    window.removeEventListener('message', onMessage);
  };
}
