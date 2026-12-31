import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { aiGate, logAiUsage } from '../_shared/aiUsage.ts';
import { dispatch, resumeQueued, type Port } from './service.ts';
import { RuleError } from './engine.ts';

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'private, no-store',
  'Content-Type': 'application/json',
};
const send = (data: unknown, status = 200) => new Response(JSON.stringify(data), { headers, status });
const model = 'google/gemini-2.5-flash';
class AccessDenied extends Error {}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers });
  if (req.method !== 'POST') return send({ error: 'POST required.' }, 405);
  try {
    const authorization = req.headers.get('authorization');
    if (!authorization?.startsWith('Bearer ')) throw new AccessDenied();
    const url = Deno.env.get('SUPABASE_URL')!;
    const user = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: authorization } },
    });
    const { data: auth, error: authError } = await user.auth.getUser();
    if (authError || !auth.user) throw new AccessDenied();
    const id = auth.user.id;
    const raw = await req.text();
    if (raw.length > 1200000) return send({ error: 'The campaign file is too large.' }, 413);
    const input = JSON.parse(raw);
    const campaign = input.campaign;
    if (typeof campaign !== 'string' || !/^[0-9a-f-]{36}$/i.test(campaign)) throw new AccessDenied();
    const db = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    let club = '';
    const port: Port = {
      now: Date.now,
      async read() {
        const { data: actor, error } = await db.rpc('flamingo_access', {
          p_campaign: campaign,
          p_user: id,
        });
        if (error) throw error;
        if (!actor) throw new AccessDenied();
        club = actor.club;
        const { data, error: readError } = await db
          .from('flamingo_rooms')
          .select('revision,story')
          .eq('campaign_id', campaign)
          .maybeSingle();
        if (readError) throw readError;
        return { rev: data?.revision ?? 0, story: data?.story ?? null, actor };
      },
      async save({ story, rev, actor }) {
        const { data, error } = await db.rpc('flamingo_save', {
          p_campaign: campaign,
          p_actor: actor,
          p_story: story,
          p_revision: rev,
        });
        if (error) throw error;
        return data;
      },
      async generate({ system, data }, task) {
        const gate = await aiGate(user);
        const key = Deno.env.get('LOVABLE_API_KEY');
        if (!gate.enabled || gate.clubId !== club || !key) throw new Error('Director unavailable');
        const info = { model, userId: id, clubId: club, functionName: 'flamingo-director', feature: task };
        const response = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model,
            temperature: task === 'scene' ? 0.65 : 0.5,
            max_tokens: task === 'scene' ? 2800 : 6800,
            messages: [
              { role: 'system', content: system },
              { role: 'user', content: JSON.stringify(data) },
            ],
            response_format: { type: 'json_object' },
          }),
          signal: AbortSignal.timeout(task === 'scene' ? 28000 : 38000),
        });
        if (!response.ok) {
          await logAiUsage(info, null, { success: false, errorStatus: response.status });
          throw new Error('Director unavailable');
        }
        const payload = await response.json();
        await logAiUsage(info, payload.usage);
        return JSON.parse(payload.choices[0].message.content);
      },
      async alert(users) {
        if (!users.length) return;
        await user.functions.invoke('send-push-notification', {
          body: {
            type: 'narrative',
            target_user_ids: users,
            club_id: club,
            title: 'The Flamingo Protocol',
            message: 'There’s a question for your character.',
            url: '/narrative/' + campaign,
            tag: 'dh-flamingo-' + campaign,
          },
        });
      },
    };
    const result = await dispatch(port, input);
    if (['reply', 'retry', 'guide'].includes(input.action.type)) {
      const runtime = (
        globalThis as typeof globalThis & { EdgeRuntime?: { waitUntil: (job: Promise<void>) => void } }
      ).EdgeRuntime;
      if (runtime) runtime.waitUntil(resumeQueued(port).catch(() => undefined));
    }
    // Omit unchanged book bodies on routine refreshes. Each view still
    // revalidates membership, updates timers and filters the current cast.
    if (input.action.type === 'view' && input.bookSize === result.view.chapters.length) {
      return send({ ...result, view: { ...result.view, chapters: null } });
    }
    return send(result);
  } catch (e) {
    if (e instanceof AccessDenied) return send({ error: 'Join the campaign to open this edition.' }, 403);
    if (e instanceof RuleError) return send({ error: e.message }, 409);
    if (e instanceof SyntaxError || e instanceof TypeError)
      return send({ error: 'Check the campaign file or refresh the scene.' }, 400);
    return send({ error: 'The room could not be reached. Refresh to check your last action.' }, 503);
  }
});
