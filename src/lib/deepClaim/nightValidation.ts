import { z } from 'zod';
import { DEEP_CLAIM_MINERAL_IDS, DEEP_CLAIM_RESOURCE_IDS, DEEP_CLAIM_SPECIALTIES, DEEP_CLAIM_STAT_IDS, type DeepClaimSnapshot } from './types';
import type { ShiftReview } from './night';

// Only the public shift projection belongs here. Never accept raw order, event or
// quote rows, even if they happen to include all the fields the UI needs.
const count = z.number().int().safe().nonnegative();
const positive = count.min(1);
const id = z.string().regex(/^[\w-]{1,128}$/);
const label = z.string().min(1).max(300).refine(s => s.trim().length > 0);
const timestamp = z.string().datetime({offset:true});
const resource = z.enum(DEEP_CLAIM_RESOURCE_IDS);
const goods = z.record(resource, count);
const unique = (items: unknown[]) => new Set(items).size === items.length;
const members = z.array(id).min(1).max(3).refine(unique);
const minutes = z.union([z.literal(20), z.literal(60), z.literal(180)]);
const x = count.max(95), y = positive.max(999);
const risk = count.max(10_000);
const crew = positive.max(4);
const row = z.object({
  worker_ids:members, team_id:id.nullish(), x, y, minutes, allowed:z.boolean(), reason:label.nullable(),
  wages:count, fee:count, energy:count.max(3), risk_bps:risk, duration_seconds:positive, travel_seconds:count,
  estimated_yield:z.object({ min:count, max:count }).strict(), space:count, skipped:label.nullish(),
}).strict().refine(r => r.allowed === (r.reason === null) && r.duration_seconds === r.minutes * 60
  && r.estimated_yield.min <= r.estimated_yield.max && r.space <= r.estimated_yield.max
  && (!r.allowed || (r.travel_seconds < r.duration_seconds && r.energy === ({20:1,60:2,180:3})[r.minutes])));

const review = z.object({
  allowed:z.boolean(), reasons:z.array(label).max(8), rows:z.array(row).max(4),
  cost:count, space:count, free:count, revision:count, review_hash:z.string().regex(/^[a-f0-9]{64}$/),
  transfers:z.array(z.object({ job_id:id, goods }).strict()).max(7).optional(),
}).strict().refine(q => {
  const loads = q.transfers ?? [];
  if (q.allowed !== !q.reasons.length || (q.rows.length && loads.length)) return false;
  if (q.cost !== q.rows.reduce((total,r) => total + r.wages + r.fee, 0)) return false;
  if (loads.length) {
    const total = loads.reduce((sum,t) => sum + Object.values(t.goods).reduce((n,amount) => n+amount,0),0);
    return unique(loads.map(t => t.job_id)) && q.space === total && total <= q.free && q.allowed === (total > 0);
  }
  return q.space === q.rows.reduce((total,r) => total + r.space, 0) && (!q.allowed || (
    q.rows.length > 0 && q.rows.every(r => r.allowed) && unique(q.rows.flatMap(r => r.worker_ids))
    && unique(q.rows.map(r => [r.x,r.y].join(':')))
  ));
});

export function parseShiftReview(value: unknown): ShiftReview {
  const result = review.safeParse(value);
  if (!result.success) throw new Error('Invalid shift review. Refresh the plan and try again.');
  return result.data as ShiftReview;
}

const team = z.object({
  id, name:z.string().regex(/^[A-Za-z0-9][A-Za-z0-9 .'-]{0,23}$/).refine(s => s === s.trim()),
  badge:z.enum(['pick','lamp','cart','gear','crystal','rail']), worker_ids:members,
  mode:z.enum(['explore','extract','survey','infrastructure']).nullable(), version:positive,
}).strict();
const specialty = z.enum(DEEP_CLAIM_SPECIALTIES);
const specialist = z.object({
  id, name:label, specialty, traits:z.array(label).max(8), hired:z.boolean(),
  operating_day:z.string().date(), wage:positive, hire_cost:positive,
  stats:z.record(z.enum(DEEP_CLAIM_STAT_IDS),positive.max(100)).refine(s => Object.keys(s).length === DEEP_CLAIM_STAT_IDS.length),
}).strict();
const policy = z.object({
  version:z.literal(1), mode:z.enum(['available','list']),
  crews:z.array(z.object({ team_id:id, worker_ids:members, starts:positive.max(3), minutes:z.array(minutes).min(1).max(3) }).strict()).min(1).max(2),
  sites:z.array(z.tuple([x,y])).min(1).max(12),
  priority:z.array(z.enum(DEEP_CLAIM_MINERAL_IDS)).min(1).max(12).refine(unique), quotas:z.record(resource,positive.max(100_000)),
  allow_other_materials:z.boolean(), max_elapsed_minutes:count.min(20).max(360), max_spend:positive.max(1_000_000),
  cash_floor:count.min(2).max(100_000_000), energy_floor:count.max(5), storage_headroom:count.max(480),
  max_delay_risk_bps:risk, gear_floor:count.max(1_000), min_margin:count.max(99_999).optional(), store_order_cargo:z.boolean(),
  store_extra_job_ids:z.array(id).max(7).refine(unique),
}).strict().refine(p => unique(p.crews.flatMap(c => c.worker_ids)) && unique(p.sites.map(s => s.join(':')))
  && Object.keys(p.quotas).every(k => p.priority.some(material => material === k)));
const order = z.object({
  id, policy, status:z.enum(['working','wrapping','complete','stopped','held','expired']),
  started_at:timestamp, ends_at:timestamp, spent:count, stored:goods, reason:label.nullable(),
  starts:z.array(positive.max(3)).min(1).max(2), store_enabled:z.boolean(),
}).strict().refine(o => o.spent <= o.policy.max_spend && (!o.store_enabled || o.policy.store_order_cargo)
  && o.starts.length === o.policy.crews.length && o.starts.every((n,i) => n <= o.policy.crews[i].starts)
  && Date.parse(o.ends_at) - Date.parse(o.started_at) === 60_000 * o.policy.max_elapsed_minutes);

const empty = z.object({}).strict();
const details = {
  start:z.object({ crew, ordinal:positive.max(3), x,y, material:z.enum(DEEP_CLAIM_MINERAL_IDS), minutes,
    wages:count, fee:count, worker_ids:members, team_id:id.nullable(), skipped:label.nullish(), completes_at:timestamp }).strict(),
  store:z.object({ goods }).strict(),
  return:z.object({ crew }).strict(),
  hold:z.object({ crew, reason:label }).strict(),
  stop:z.object({ revoke_storage:z.boolean() }).strict(),
  complete:z.object({ state:z.enum(['complete','held','expired','stopped']) }).strict(),
  hire:z.object({ level:positive.max(2), price:positive }).strict(),
  sign:empty, grant:empty, revoke:empty,
};
const event = z.object({
  seq:positive, at:timestamp, applied_at:timestamp, job_id:id.nullable(), order_id:id.nullable(),
  kind:z.enum(['start','store','return','hold','stop','complete','hire','sign','grant','revoke']), detail:z.unknown(),
}).strict().refine(e => details[e.kind].safeParse(e.detail).success
  && (!['start','store','return','hold','grant','revoke'].includes(e.kind) || !!e.job_id)
  && (!['sign','stop','hold','return','complete'].includes(e.kind) || !!e.order_id));
const moment = { id,x,y,at:timestamp };
const stories = z.object({
  overlap_at:timestamp.nullable(),
  landing:z.object({ ...moment, y:y.min(600), worker_ids:members }).strict().nullable(),
  journal:z.object({ ...moment, status:z.enum(['pending','kept','salvaged','sold']),resolved_at:timestamp.nullable() }).strict().nullable(),
  patches:z.array(z.object({ ...moment, team_id:id, worker_ids:members, kind:z.enum(['deep','cleared','installed']) }).strict()).max(18).optional(),
}).strict();
const management = z.object({
  management_version:z.literal(1), revision:count, unlocked:z.boolean(), teams:z.array(team).max(6),
  specialist:specialist.nullable(), next_specialist:specialty.nullable(), office4:z.boolean(), purchases:z.boolean(),
  automation:z.boolean(), art:z.boolean(), manager_level:count.max(2), qualifying_orders:count,
  manager_requirements:z.array(label).max(12), order:order.nullable(), cursor:count, grants:z.array(id).max(1),
  events:z.array(event).max(64), stories:stories.optional(),
}).strict();

export function validShiftManagement(snapshot: DeepClaimSnapshot): boolean {
  const parsed = management.safeParse(snapshot.management);
  if (!parsed.success || !snapshot.company) return false;
  const m = parsed.data;
  const workers = new Set(snapshot.workers.map(w => w.id));
  // Named crews may be edited or disbanded after a start. A frozen order
  // references actual employees, independent of any current team membership.
  return m.revision === snapshot.revision
    && unique(m.teams.map(t => t.id)) && unique(m.teams.map(t => t.name.toLowerCase()))
    && m.teams.every(t => t.worker_ids.every(w => workers.has(w)))
    && (!m.specialist || (m.specialist.operating_day === snapshot.company.energy_day
      && snapshot.buildings.some(b => b.key === 'workers_quarters' && b.level >= 2)))
    && (!m.order || (m.order.policy.crews.length <= m.manager_level && m.order.policy.crews.every(t => t.worker_ids.every(w => workers.has(w)))))
    && m.events.every((e,i) => !i || e.seq < m.events[i-1].seq)
    && m.grants.every(id => snapshot.expeditions.some(j => j.id === id && j.status === 'active' && !j.tutorial && ['explore','extract'].includes(j.mode)));
}
