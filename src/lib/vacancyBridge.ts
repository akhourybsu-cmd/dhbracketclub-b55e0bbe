import { supabase } from '@/integrations/supabase/client';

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
export function attachVacancyBridge(iframe: HTMLIFrameElement, clubId: string): () => void {
  const origin = window.location.origin;
  let mounted = true;

  async function onMessage(event: MessageEvent) {
    const frame = iframe.contentWindow;
    if (event.origin !== origin || !frame || event.source !== frame) return;
    const message = event.data;
    if (!message || typeof message !== 'object' || message.source !== 'vacancy-client') return;
    if (typeof message.id !== 'string' || message.id.length > 80) return;
    if (message.op !== 'load' && message.op !== 'act') return;

    let reply: Reply;
    try {
      const { data, error } = await supabase.functions.invoke('vacancy-state', {
        body: { clubId, op: message.op, id: message.id, action: message.action },
      });
      if (error) {
        const response = error.context;
        let detail: unknown;
        if (response instanceof Response) {
          try { detail = await response.json(); } catch { /* Some gateways return plain text. */ }
        }
        reply = isReply(detail) && detail.error
          ? { error: detail.error, code: detail.code ?? 'unavailable' }
          : { error: 'The shared colony is unavailable. Check your connection or ask your club admin whether the game service is deployed.', code: 'unavailable' };
      } else if (isReply(data) && data.state && typeof data.playerId === 'string') {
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
