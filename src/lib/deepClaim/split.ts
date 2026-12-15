import type { BatchRow, ShiftTeam } from "./night";
import { claimTargets } from '@/components/deepClaim/display';
import { DURATION_OPTIONS } from './catalog';
import type { CompanyGoal } from './companyGoals';
import { compareLoadouts } from './loadout';
import { energyCost } from './simulation';
import type { DeepClaimCandidate, DeepClaimDuration, DeepClaimPoint, DeepClaimSnapshot, DeepClaimTile, DeepClaimWorker } from './types';

export const siteKey = (site: DeepClaimPoint) => `${site.x}:${site.y}`;
export function splitSites(snapshot: DeepClaimSnapshot) {
  const tiles = new Map(snapshot.world?.tiles.map(tile => [siteKey(tile), tile]));
  return claimTargets(snapshot, 'extract').map(point => tiles.get(siteKey(point))!);
}
export function availableLanes(snapshot: DeepClaimSnapshot) {
  return Math.max(0, (snapshot.company?.crew_slots ?? 0) - snapshot.expeditions.filter(job => job.status === 'active').length);
}

/** Estimates only. Use one real site and the disclosed starting stats, never create an employee. */
export function compareApplicant(data: DeepClaimSnapshot, site: DeepClaimPoint, candidate: DeepClaimCandidate) {
  const request = { target: site, mode: 'extract', project: 'supports', minutes: 20, tutorial: false } as const;
  const worker: DeepClaimWorker = { ...candidate, xp: 0, level: 1, energy: 6, assigned_job_id: null };
  const trial = compareLoadouts({ ...request, snapshot: { ...data, workers: [worker] } })?.current?.([candidate.id]);
  const other = compareLoadouts({ ...request, snapshot: data })?.solo;
  if (!trial) return null;
  const alternative = data.workers.find(person => other?.ids.includes(person.id));
  return { units: trial.grade, other: alternative && other ? { name: alternative.name, wage: other.wage, units: other.grade } : null };
}

export function hireSummary(snapshot: DeepClaimSnapshot, selection: DeepClaimCandidate[]) {
  const fees = selection.reduce((sum, person) => sum + person.hire_cost, 0);
  const wage = selection.reduce((sum, person) => sum + person.wage, 0);
  const beds = snapshot.company?.worker_capacity ?? 3;
  const occupied = snapshot.workers.length + selection.length;
  const shortage = Math.max(0, occupied - beds);
  const housing = snapshot.buildings.find(site => site.key === 'workers_quarters')?.upgrade_cost;
  const cash = snapshot.company?.cash ?? 0;
  return { fees, wage, occupied, beds, shortage, housing, missing: Math.max(0, fees + 2 - cash),
    withHousing: shortage ? housing == null ? null : fees + housing + 2 : fees + 2 };
}

export interface SplitSeed {
  target: DeepClaimPoint | null;
  workerIds: readonly string[];
  durationMinutes: DeepClaimDuration;
}
export interface SplitChoice {
  rows: BatchRow[];
  label: string;
}

export function splitCosts(snapshot: DeepClaimSnapshot, rows: BatchRow[]) {
  const payroll = new Map(snapshot.workers.map(person => [person.id, person.wage ?? 0]));
  const used = new Set(rows.flatMap(row => row.worker_ids));
  const entries = rows.map(row => {
    const energy = energyCost(row.minutes);
    return { wage: row.worker_ids.reduce((sum, id) => sum + (payroll.get(id) ?? 0) * energy, 0), energy: row.worker_ids.length * energy };
  });
  return {
    entries, wages: entries.reduce((sum, entry) => sum + entry.wage, 0), energy: entries.reduce((sum, entry) => sum + entry.energy, 0),
    reserve: snapshot.workers.filter(worker => !worker.assigned_job_id && !used.has(worker.id)),
  };
}

/** An unsent team assignment must still name precisely the chosen workers. */
export function splitIssues(snapshot: DeepClaimSnapshot, rows: BatchRow[], sites: DeepClaimTile[], teams: ShiftTeam[]) {
  const allowed = new Set(sites.map(siteKey));
  const people = new Map(snapshot.workers.map(person => [person.id, person]));
  const used = new Set<string>(), destinations = new Set<string>();
  let cash = snapshot.company?.cash ?? 0;
  return rows.map((row, index) => {
    const team = teams.find(item => item.id === row.team_id);
    const reasons: string[] = [];
    if (index >= availableLanes(snapshot)) reasons.push('No open Office slot.');
    if (row.team_id && (!team || team.worker_ids.join() !== row.worker_ids.join())) reasons.push('This roster changed. Choose it again or use individual workers.');
    if (!allowed.has(siteKey(row))) reasons.push('Choose an open deposit.');
    else if (destinations.has(siteKey(row))) reasons.push('Another crew has this site.');
    destinations.add(siteKey(row));
    if (!row.worker_ids.length || row.worker_ids.length > 3) reasons.push('Pick one to three workers.');
    for (const id of row.worker_ids) {
      const worker = people.get(id);
      if (!worker) reasons.push('Choose a current employee.');
      else if (used.has(id)) reasons.push(`${worker.name} is in another row.`);
      else if (worker.assigned_job_id) reasons.push(`${worker.name} is already out.`);
      else if (worker.energy < energyCost(row.minutes)) reasons.push(`${worker.name} needs ${energyCost(row.minutes)} energy.`);
      used.add(id);
      cash -= (worker?.wage ?? 0) * energyCost(row.minutes);
    }
    if (cash < 0) reasons.push(`Short ${-cash} cr for wages.`);
    return reasons;
  });
}

interface Solo {
  row: BatchRow;
  tile: DeepClaimTile;
  coverage: number;
  energy: number;
  wage: number;
  safety: number;
}

const plannedRoute: [number, number, string][] = [
  [50, 1, 'Mara Flint'], [47, 2, 'Ivo Vale'], [49, 2, 'Mara Flint'],
  [46, 1, 'Tessa Pike'], [47, 3, 'Ivo Vale'], [49, 3, 'Tessa Pike'],
];

/** Evaluate at most six disclosed sites against a small solo shortlist. Re-run on snapshot changes only.
 * The opening example uses the original workers when the actual route, stock and energy still allow it.
 * Every result is an unpaid draft and needs a full server batch review.
 */
export function splitChoices(snapshot: DeepClaimSnapshot, sites: DeepClaimTile[], goal?: CompanyGoal | null, seed?: SplitSeed): SplitChoice[] {
  const people = snapshot.workers.filter(worker => !worker.assigned_job_id && worker.energy > 0);
  if (people.length < 2 || sites.length < 2 || !snapshot.company) return [];
  const missing = new Map(goal?.requirements.filter(req => req.resourceId && req.target > req.current).map(req => [req.resourceId, req.target - req.current]));
  const need = (site: DeepClaimTile) => Math.min(site.remaining, missing.get(site.material) ?? 0);
  const priority = (tile: DeepClaimTile) => seed?.target && siteKey(seed.target) === siteKey(tile) ? -1 :
    plannedRoute.findIndex(([x, y]) => x === tile.x && y === tile.y) + 1 || 7;
  const shortlist = [...sites].sort((a, b) => need(b) - need(a) || priority(a) - priority(b) || a.y - b.y || a.x - b.x).slice(0, 6);
  const focus = sites.find(tile => seed?.target && siteKey(seed.target) === siteKey(tile));
  if (focus && !shortlist.includes(focus)) shortlist[shortlist.length - 1] = focus;
  const roster = [...people].sort((a, b) => (a.wage ?? 0) - (b.wage ?? 0) || b.stats.mining - a.stats.mining || a.id.localeCompare(b.id));
  const candidates = Array.from(new Set([
    ...people.filter(worker => seed?.workerIds.includes(worker.id) || plannedRoute.some(([, , name]) => worker.name === name)),
    ...roster.slice(0, 2),
    ...[...people].sort((a, b) => b.stats.mining - a.stats.mining).slice(0, 2),
    ...[...people].sort((a, b) => b.stats.logistics - a.stats.logistics).slice(0, 1),
  ])).slice(0, 7);
  const rows: Solo[] = [];
  for (const site of shortlist) {
    for (const { minutes, energy } of DURATION_OPTIONS) {
      const plans = compareLoadouts({ snapshot: { ...snapshot, workers: candidates }, target: site, minutes, mode: 'extract', project: 'supports', tutorial: false });
      if (!plans?.best) continue;
      for (const worker of candidates) {
        const plan = plans.current([worker.id]);
        if (!plan) continue;
        rows.push({ row: { x: site.x, y: site.y, minutes, worker_ids: [worker.id] }, tile: site, coverage: plan.grade,
          energy, wage: plan.wage, safety: plan.safety });
      }
      if (plans.solo && need(site) <= plans.solo.grade) break;
    }
  }
  const pairs = [];
  for (let i = 0; i < rows.length; i++) {
    const first = rows[i];
    for (let j = i + 1; j < rows.length; j++) {
      const second = rows[j];
      if (first.tile === second.tile || first.row.worker_ids[0] === second.row.worker_ids[0]) continue;
      const wages = first.wage + second.wage;
      if (wages > snapshot.company.cash) continue;
      const firstCredit = Math.min(need(first.tile), first.coverage);
      const secondCredit = Math.min(need(second.tile) - (first.tile.material === second.tile.material ? firstCredit : 0), second.coverage);
      pairs.push({
        rows: [first.row, second.row], useful: firstCredit + Math.max(0, secondCredit),
        time: first.row.minutes + second.row.minutes, energy: first.energy + second.energy,
        wages, safety: first.safety + second.safety,
        key: [first, second].map(item => `${siteKey(item.tile)}:${item.row.worker_ids[0]}`).join('|'),
      });
    }
  }
  pairs.sort((a, b) => b.useful - a.useful || a.time - b.time || a.energy - b.energy || a.wages - b.wages || b.safety - a.safety || a.key.localeCompare(b.key));
  const choices: SplitChoice[] = [];
  if (seed && focus) {
    const first = seed.workerIds.find(id => people.some(worker => worker.id === id && worker.energy >= energyCost(seed.durationMinutes)));
    const pay = (people.find(worker => worker.id === first)?.wage ?? 0) * energyCost(seed.durationMinutes);
    const other = rows.find(choice => choice.tile !== focus && choice.row.worker_ids[0] !== first && choice.wage + pay <= snapshot.company!.cash);
    if (first && other) choices.push({ label: 'Your worksite', rows: [{ x: focus.x, y: focus.y, worker_ids: [first], minutes: seed.durationMinutes }, other.row] });
  }
  if (!choices.length && !pairs[0]?.useful) {
    for (let i = 0; i < plannedRoute.length; i += 2) {
      const match = plannedRoute.slice(i, i + 2).map(([x, y, name]) => rows.find(item =>
        item.row.x === x && item.row.y === y && item.row.minutes === 20 && item.row.worker_ids[0] === people.find(worker => worker.name === name)?.id));
      if (match[0] && match[1] && match[0].wage + match[1].wage <= snapshot.company.cash) {
        choices.push({ label: 'Gus’s route', rows: [match[0].row, match[1].row] });
        break;
      }
    }
  }
  for (const pair of pairs) {
    if (choices.some(choice => choice.rows.every(row => pair.rows.some(other => siteKey(row) === siteKey(other))))) continue;
    choices.push({ label: pair.useful ? 'Pinned goal' : 'Low wages', rows: pair.rows });
    if (choices.length === 2) break;
  }
  return choices;
}

/** Session drafts store only proposed identities, times and targets. Always recheck against the live company. */
export function splitDraftKey(snapshot: DeepClaimSnapshot) {
  const company = snapshot.company;
  return company ? ['deep-claim:split:v1', company.user_id, company.club_id, company.id].map(encodeURIComponent).join(':') : '';
}
export function readSplitDraft(key: string): BatchRow[] | null {
  try {
    if (!key) return null;
    const raw = sessionStorage.getItem(key);
    if (!raw || raw.length > 4096) return null;
    const values: BatchRow[] = JSON.parse(raw);
    if (!Array.isArray(values) || values.length < 2 || values.length > 4 || !values.every(row =>
      row && Number.isInteger(row.x) && row.x >= 0 && row.x <= 95 && Number.isInteger(row.y) && row.y >= 1 &&
      [20, 60, 180].includes(row.minutes) && Array.isArray(row.worker_ids) && row.worker_ids.length <= 3 &&
      row.worker_ids.every(id => typeof id === 'string' && id.length <= 80) && (row.team_id == null || typeof row.team_id === 'string')
    )) return null;
    return values.map(({ x, y, worker_ids, minutes, team_id }) => ({ x, y, worker_ids, minutes, ...(team_id ? { team_id } : {}) }));
  } catch { return null; }
}
export function saveSplitDraft(key: string, rows: BatchRow[] | null) {
  if (!key) return;
  try {
    if (rows) sessionStorage.setItem(key, JSON.stringify(rows));
    else sessionStorage.removeItem(key);
  } catch { /* Storage can be unavailable. The editable plan still lives in component state. */ }
}
