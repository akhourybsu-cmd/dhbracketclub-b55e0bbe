-- Private operator query. Run as a privileged database operator in one psql session:
--   BEGIN READ ONLY;
--   SET LOCAL vacancy.report_club = '<club UUID>';
--   \i scripts/vacancy-observation-report.sql
--   ROLLBACK;
-- There is no default club. No member identifiers, action payloads or names are returned.
-- Both 21-day windows are [start,end) in UTC, even when the session observes DST.
-- Only timed receipts count. Each stream's first evidence is a lower bound on
-- observed history, not proof of continuous collection. Empty counts mean no
-- evidence. A later offline sync can revise an earlier period's simulated results.
with selected as (
  select c.club_id, date_trunc('day', current_timestamp, 'UTC') as cutoff
  from public.vacancy_colonies c
  where c.club_id = nullif(current_setting('vacancy.report_club', true), '')::uuid
), periods as (
  select s.club_id, w.period,
    s.cutoff - (w.days_back * interval '24 hours') as starts_at,
    s.cutoff - ((w.days_back - 21) * interval '24 hours') as ends_at
  from selected s cross join (values ('prior',42), ('recent',21)) w(period,days_back)
), evidence as (
  select (select min(accepted_at) from public.vacancy_action_receipts
          where club_id=s.club_id and accepted_at is not null) as first_accepted,
         (select min(occurred_at) from public.vacancy_observations
          where club_id=s.club_id) as first_occurred,
         (select min(recorded_at) from public.vacancy_observations
          where club_id=s.club_id) as first_recorded
  from selected s
), timed as (
  select p.period, r.member_id, r.action->>'op' as op, r.action->>'verb' as verb,
    case when r.action->>'type' in ('roomKey','createSurvivor','join','leave','assist','raid','staff',
      'north','market','stays','fronts','desk','patch','hub','item','readReceipt','readReports','dismissPromotion','upgrade')
      then r.action->>'type' else 'other' end as kind
  from periods p join public.vacancy_action_receipts r on r.club_id=p.club_id
    and r.accepted_at>=p.starts_at and r.accepted_at<p.ends_at
), activity as (
  select period, member_id,
    count(*) as actions,
    count(*) filter(where kind in ('readReceipt','readReports')) as reads,
    count(*) filter(where kind='dismissPromotion') as dismissals,
    count(*) filter(where kind='fronts' and op='move') as positions,
    count(*) filter(where kind='fronts' and op<>'move') as yard,
    count(*) filter(where kind='desk') as desk,
    count(*) filter(where kind='join') as signups,
    count(*) filter(where kind='leave') as withdrawals,
    count(*) filter(where kind='hub' and verb='freight') as trucks,
    count(*) filter(where kind='market' and op='offer') as offers,
    count(*) filter(where kind='market' and op='accept') as accepts
  from timed group by period, member_id
), outcomes as (
  select p.period, p.ends_at, o.*,
    (o.tier=2 and o.min_crew=1 and o.max_crew>1 and o.outcome<>'Did not depart') as optional_pair
  from periods p join public.vacancy_observations o on o.club_id=p.club_id
    and o.occurred_at>=p.starts_at and o.occurred_at<p.ends_at
), dispatches as (
  -- A camp assistant never fills a traveling role. Exclude no-shows from either denominator.
  select period, outcome, count(*) as n,
    count(*) filter(where optional_pair and crew=1) as solo,
    count(*) filter(where optional_pair and crew>1) as paired
  from outcomes where kind='dispatch' group by period,outcome
)
select p.period, p.starts_at, p.ends_at, e.first_accepted, e.first_occurred, e.first_recorded,
  case when a.accepted_actions=0 then 'no receipts'
       when e.first_accepted>p.starts_at then 'partial' else 'observed' end as receipt_history,
  case when o.observations=0 then 'no events'
       when e.first_recorded>p.starts_at or e.first_occurred>p.starts_at then 'partial'
       else 'observed' end as event_history,
  -- The overlap is a count of members seen in both windows. Never infer a new
  -- account from a missing row in a partial prior period.
  case when p.period='recent' then
    (select count(*) from activity x join activity y using(member_id)
     where x.period='prior' and y.period='recent') end as also_active_in_prior,
  (select jsonb_object_agg(kind, n) from
    (select kind, count(*) n from timed where period=p.period group by kind) counts) as by_action,
  a.*, o.*, d.by_outcome,
  n.first_supplies, n.last_supplies,
  case when o.nights>1 then n.last_supplies-n.first_supplies end as observed_supply_change,
  l.survivors_at_last_night, l.lowest_level, l.median_level, l.highest_level,
  -- One snapshot of the latest saved colony. Never attribute current balances
  -- to a historical period or count an unspent pledge as a favor consumed.
  case when p.period='recent' and c.state ? 'syncedAt' then jsonb_build_object(
    'synced_at_ms', (c.state->>'syncedAt')::bigint,
    'supplies', (c.state#>>'{colony,supplies}')::bigint,
    'favors_free', (c.state#>>'{colony,town,favors}')::bigint,
    'favors_pledged',
      jsonb_array_length(jsonb_path_query_array(c.state, '$.colony.town.raid.crew[*] ? (@.favor == "yes")')) +
      jsonb_array_length(jsonb_path_query_array(c.state, '$.colony.town.defense.crew[*] ? (@.favor == "yes")')),
    'lifetime_crates', (c.state#>>'{colony,freight,sent}')::bigint
  ) end as latest_saved_stock
from periods p cross join evidence e
join public.vacancy_colonies c on c.club_id=p.club_id
-- Reduce each source separately to avoid multiplying receipts by resolutions or residents.
cross join lateral (
  select count(*) as active_members, coalesce(sum(actions),0) as accepted_actions,
    coalesce(sum(reads),0) as report_acknowledgments, coalesce(sum(dismissals),0) as promotion_dismissals,
    -- A last stop is persisted for the avatar. Separate it from decisions.
    coalesce(sum(positions),0) as avatar_updates, coalesce(sum(yard),0) as settlement_orders,
    coalesce(sum(actions-reads-dismissals-positions),0) as other_actions,
    coalesce(sum(desk),0) as desk_submissions, coalesce(sum(signups),0) as mission_signups,
    count(*) filter(where desk>0 and signups>0) as desk_and_signup_members,
    count(*) filter(where desk>0 and signups=0) as desk_without_signup_members,
    count(*) filter(where desk=0 and signups>0) as signup_without_desk_members,
    coalesce(sum(withdrawals),0) as withdrawals,
    -- Direct contributions only. Bookings and automatic on-return cargo do
    -- not spend existing stock and are not additional player actions.
    coalesce(sum(trucks),0) as freight_trucks,
    count(*) filter(where trucks>0) as freight_contributors,
    coalesce(sum(offers),0) as market_offers, coalesce(sum(accepts),0) as market_accepts
  from activity where period=p.period
) a
cross join lateral (
  select count(*) as observations, count(*) filter(where recorded_at>=ends_at) as recorded_after_window,
    round(avg(extract(epoch from recorded_at-occurred_at))/60,1) as mean_lag_minutes,
    count(*) filter(where kind='expired') as market_expirations,
    count(*) filter(where kind='dispatch' and outcome='Did not depart') as no_departures,
    count(*) filter(where kind='dispatch' and outcome<>'Did not depart') as departures,
    count(*) filter(where kind='dispatch' and assistants>0 and outcome<>'Did not depart') as assisted_departures,
    count(*) filter(where kind='dispatch' and desk_minutes>0) as desk_shortened,
    sum(desk_minutes) filter(where kind='dispatch') as desk_minutes_saved,
    count(*) filter(where kind='dispatch' and return_failed) as failed_returns,
    count(*) filter(where kind='dispatch' and optional_pair) as optional_departures,
    count(*) filter(where kind='dispatch' and optional_pair and crew>1) as optional_paired,
    round(avg(paired_after) filter(where kind='dispatch' and optional_pair and crew>1),1) as mean_pairing_minutes,
    count(*) filter(where kind='night') as nights,
    count(*) filter(where kind='night' and base_cost>0 and due=0) as fully_offset_nights,
    count(*) filter(where kind='night' and shortage>0) as short_nights,
    sum(shortage) filter(where kind='night') as supplies_short,
    sum(paid) filter(where kind='night') as supplies_paid,
    sum(production) filter(where kind='night') as overnight_production,
    count(*) filter(where kind='project') as projects,
    coalesce(sum(spent) filter(where kind='project'),0) as project_spend
  from outcomes where period=p.period
) o
cross join lateral (
  select jsonb_object_agg(outcome,jsonb_build_object(
    'all',n,'optional_solo',solo,'optional_paired',paired)) as by_outcome
  from dispatches where period=p.period
) d
cross join lateral (
  -- Change across recorded night closes includes daytime play. Payment and production
  -- above describe the direct overnight effects. One close cannot establish a trend.
  select (array_agg(supplies order by occurred_at,revision,event_no))[1] as first_supplies,
         (array_agg(supplies order by occurred_at desc,revision desc,event_no desc))[1] as last_supplies
  from outcomes where period=p.period and kind='night'
) n
cross join lateral (
  select count(*) as survivors_at_last_night, min(level) as lowest_level,
         percentile_cont(0.5) within group(order by level) as median_level, max(level) as highest_level
  from unnest((select levels from outcomes where period=p.period and kind='night'
               order by occurred_at desc,revision desc,event_no desc limit 1)) as occupants(level)
) l
order by p.starts_at;
