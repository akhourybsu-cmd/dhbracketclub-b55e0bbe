import { createClient } from 'npm:@supabase/supabase-js@2.103.3';
import { serveLandfall } from './handler.mjs';

const url = Deno.env.get('SUPABASE_URL')!;
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const db = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, options);

Deno.serve((req) =>
  serveLandfall(req, async (token: string) => {
    // Keep the user's JWT on its own client. Only the server can commit a simulation.
    const caller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      ...options,
      global: { headers: { Authorization: 'Bearer ' + token } },
    });
    const {
      data: { user },
      error,
    } = await caller.auth.getUser(token);
    // A rate limit or transport failure should enter the reconnect path,
    // not evict a signed-in player from the club map.
    if (error && ![400, 401, 403].includes(error.status ?? 0)) throw error;
    if (error || !user) return null;
    return {
      user,
      async allowed(club: string) {
        const gate = await caller
          .rpc('landfall_access_v1', { p_club: club })
          .abortSignal(AbortSignal.timeout(7000));
        if (gate.error) throw gate.error;
        return gate.data === true;
      },
      async sync(args: Record<string, unknown>) {
        const r = await db.rpc('landfall_sync_v1', args).abortSignal(AbortSignal.timeout(7000));
        if (r.error || !r.data) throw r.error ?? new Error('No snapshot');
        return r.data;
      },
      async displayName(id: string) {
        const r = await db
          .from('profiles')
          .select('display_name')
          .eq('id', id)
          .abortSignal(AbortSignal.timeout(7000))
          .maybeSingle();
        if (r.error) throw r.error;
        // The game uses 26 UTF-16 code units. Don't split a surrogate pair in the stored JSON.
        return r.data?.display_name?.slice(0, 26).replace(/[\uD800-\uDBFF]$/, '') || 'Developer';
      },
    };
  }),
);
