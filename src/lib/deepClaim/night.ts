// RPC dc_shift_command(p_action text,p_payload jsonb,p_expected_revision integer,p_request_id uuid,p_company_id uuid) => full dc_get snapshot with extra field management, or {refresh:true,reason:string}.
// dc_shift_preview(p_action text,p_payload jsonb,p_company_id uuid) => ShiftReview. 'dispatch_batch' sends {rows: BatchRow[]}, 'sign_order' sends {policy:ShiftPolicy}; both commands add review_hash to payload. 'store_ready' {job_ids:string[]} + review_hash.
// stop_order {order_id, revoke_storage:boolean}; hire_manager {level:1|2}; store_haul {job_id,enabled:boolean}; ack_report {through:number}.
// save_team {name,badge,worker_ids,mode?,id?,version?}, delete_team {id,version}; hire_team {name,badge,candidate_ids,mode?} or {candidate_ids:[specialist_id]}; upgrade_office {}.
import type {DeepClaimSnapshot,DeepClaimCandidate,DeepClaimSpecialty,DeepClaimMode,DeepClaimResources,DeepClaimDuration} from './types';
export type ShiftBadge = 'pick'|'lamp'|'cart'|'gear'|'crystal'|'rail';
export interface ShiftTeam {id:string; name:string; badge:ShiftBadge; worker_ids:string[]; mode:DeepClaimMode|null; version:number}
export interface BatchRow {worker_ids:string[]; x:number; y:number; minutes:DeepClaimDuration; team_id?:string|null}
export interface ShiftPolicy {
 version:1; mode:'available'|'list'; crews:{team_id:string;worker_ids:string[];starts:number;minutes:DeepClaimDuration[]}[];
 sites:[number,number][]; priority:string[]; quotas:DeepClaimResources; allow_other_materials:boolean;
 max_elapsed_minutes:number; max_spend:number; cash_floor:number; energy_floor:number; storage_headroom:number; max_delay_risk_bps:number; gear_floor:number;
 min_margin?:number; // Per departure. Omit to allow low-value work, zero requires estimated break-even.
 store_order_cargo:boolean; store_extra_job_ids:string[];
}
export interface ShiftRow extends BatchRow { allowed:boolean; reason:string|null; wages:number; fee:number; risk_bps:number; duration_seconds:number; energy:number; estimated_yield:{min:number;max:number}; space:number; travel_seconds:number }
export interface ShiftReview { allowed:boolean; reasons:string[]; rows:ShiftRow[]; cost:number; space:number; free:number; revision:number; review_hash:string; transfers?: {job_id:string; goods:DeepClaimResources}[] }
export interface ShiftEvent {seq:number; kind:'start'|'store'|'return'|'hold'|'stop'|'complete'|'sign'|'hire'|'grant'|'revoke'; order_id:string|null; job_id:string|null; at:string; applied_at:string; detail:Record<string,unknown>}
// start detail {crew:1,ordinal:1,x,y,material,minutes,wages,fee,worker_ids,completes_at,team_id, skipped?:string}; store {goods:{}}; hold {crew,reason:string}; return {crew}; stop {revoke_storage:boolean}
export interface ShiftOrder {id:string;policy:ShiftPolicy;status:'working'|'wrapping'|'complete'|'stopped'|'held'|'expired';started_at:string;ends_at:string;spent:number; stored:DeepClaimResources; reason:string|null; starts:number[];store_enabled:boolean}
type ShiftMoment = {id:string; x:number; y:number; at:string};
export interface ShiftManagement {
 stories?: {
   overlap_at:string|null;
   landing:(ShiftMoment & {worker_ids:string[]})|null;
   journal:(ShiftMoment & {status:'pending'|'kept'|'sold'|'salvaged';resolved_at:string|null})|null;
   patches?:(ShiftMoment & {team_id:string;worker_ids:string[];kind:'cleared'|'deep'|'installed'})[];
 };
 management_version:1;revision:number; teams:ShiftTeam[];unlocked:boolean;specialist:DeepClaimCandidate|null;next_specialist:DeepClaimSpecialty|string|null;office4:boolean;
 purchases:boolean; automation:boolean; art:boolean;
 manager_level:number;qualifying_orders:number; manager_requirements:string[];order:ShiftOrder|null;events:ShiftEvent[];cursor:number;grants:string[];
}
export type ShiftAction = 'save_team'|'delete_team'|'hire_team'|'upgrade_office'|'dispatch_batch'|'hire_manager'|'sign_order'|'stop_order'|'store_ready'|'store_haul'|'ack_report';
export interface ShiftProps {
 snapshot:DeepClaimSnapshot; management:ShiftManagement; busy:boolean; disabled:boolean; onClose:()=>void;
 preview:(op:'dispatch_batch'|'sign_order'|'store_ready',payload:Record<string,unknown>)=>Promise<ShiftReview>;
 command:(op:ShiftAction,payload:Record<string,unknown>)=>Promise<DeepClaimSnapshot>;
 open:(where:'teams'|'split'|'manager'|'storage'|'staff'|'hire'|'quarters'|'office'|'stores'|'industry'|'finds'|'scout'|'explore'|'log'|'mine')=>void;
 onFollow:(jobId:string)=>void; onDispatch:(workerIds:string[],mode:DeepClaimMode,target?:{x:number;y:number})=>void;
}
