import '../_shared/vacancy-calendar.js';
import '../_shared/vacancy-spare-data.js';
import '../_shared/vacancy-county.js';
import '../_shared/vacancy-world.js';
import '../_shared/vacancy-pace.js';
import '../_shared/vacancy-loot.js';
import '../_shared/vacancy-shop.js';
import '../_shared/vacancy-raid-puzzles.js';
import '../_shared/vacancy-raids.js';
import '../_shared/vacancy-calls.js';
import '../_shared/vacancy-line.js';
import '../_shared/vacancy-requests.js';
import '../_shared/vacancy-patch.js';
import '../_shared/vacancy-desk-puzzles.js';
import '../_shared/vacancy-desk.js';
import '../_shared/vacancy-spare-stays.js';
import '../_shared/vacancy-spare-market.js';
import '../_shared/vacancy-north-road.js';
import '../_shared/vacancy-spare-staff.js';
import '../_shared/vacancy-homes.js';
import { createClient } from 'npm:@supabase/supabase-js@2.103.3';
import '../_shared/vacancy-fronts.js';
import '../_shared/vacancy-engine.js';
import { handleVacancy, VacancyError, type VacancyServices } from './handler.ts';

const url = Deno.env.get('SUPABASE_URL')!;
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const trusted = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, options);
const rules = (globalThis as unknown as { ColonyEngine: VacancyServices['rules'] }).ColonyEngine;

Deno.serve(request => handleVacancy(request, {
  rules,
  async authenticate(token, clubId) {
    const member = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      ...options,
      global: { headers: { Authorization: 'Bearer ' + token } },
    });
    const { data, error } = await member.auth.getUser(token);
    if (error && (!error.status || error.status >= 500)) throw error;
    if (!data.user || error) throw new VacancyError(401, 'sign_in', 'Sign in to your DH club.');
    const gate = await member.rpc('vacancy_access_v1', { p_club: clubId }).abortSignal(AbortSignal.timeout(8000));
    if (gate.error) throw gate.error;
    if (typeof gate.data !== 'string') throw new VacancyError(403, 'club_unavailable', 'Vacancy is unavailable in this club.');
    return { playerId: data.user.id, timezone: gate.data };
  },
  async snapshot(clubId, memberId, requestId) {
    const result = await trusted.rpc('vacancy_snapshot_v1', {
      p_club: clubId, p_member: memberId, p_request: requestId,
    }).abortSignal(AbortSignal.timeout(8000));
    if (result.error) throw result.error;
    if (!result.data) throw new VacancyError(403, 'club_unavailable', 'This club no longer has access to Vacancy.');
    return result.data;
  },
  async commit(clubId, memberId, revision, state, requestId, action, events) {
    const result = await trusted.rpc('vacancy_commit_v2', {
      p_club: clubId, p_member: memberId, p_expected: revision, p_state: state,
      p_request: requestId, p_action: action, p_observations: events,
    }).abortSignal(AbortSignal.timeout(8000));
    if (result.error?.code === '42501') throw new VacancyError(403, 'club_unavailable', 'Vacancy is unavailable in this club.');
    if (result.error) throw result.error;
    return result.data;
  },
}));
