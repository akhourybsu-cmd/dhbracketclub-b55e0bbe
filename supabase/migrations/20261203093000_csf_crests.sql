-- Uploaded football crests are private league assets. Only normalized PNGs enter storage.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('csf-crests','csf-crests',false,524288,array['image/png'])
on conflict(id) do nothing;

create table public.csf_crest_uploads (
 id uuid primary key default gen_random_uuid(),
 club_id uuid not null references public.clubs(id),
 season_id uuid not null references public.csf_seasons(id),
 team_id uuid not null references public.csf_franchises(id) on delete cascade,
 uploaded_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 published boolean not null default false
);
alter table public.csf_crest_uploads enable row level security;
revoke all on public.csf_crest_uploads from public,anon,authenticated;
create index csf_crest_team_quota on public.csf_crest_uploads(season_id,team_id,created_at);

create function public.csf_begin_crest(p_season uuid,p_team uuid) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare s csf_seasons%rowtype; e csf_entries%rowtype; k uuid;
begin
 select * into s from csf_seasons where id=p_season for update;
 if not found or not public.csf_can_access(s.club_id) then raise exception 'League unavailable'; end if;
 select * into e from csf_entries where season_id=s.id and team_id=p_team;
 if not found or s.status<>'enrollment' or
    not (e.coach_id is not distinct from auth.uid() or (e.cpu and public.is_club_manager(auth.uid(),s.club_id))) then
   raise exception 'Only the enrolling coach can change this crest';
 end if;
 if (select count(*) from csf_crest_uploads where season_id=s.id and team_id=p_team and created_at>now()-interval '1 hour')>=8
 or (select count(*) from csf_crest_uploads where season_id=s.id and team_id=p_team)>=40 then
  raise exception 'Crest upload limit reached';
 end if;
 insert into csf_crest_uploads(club_id,season_id,team_id,uploaded_by) values(s.club_id,s.id,p_team,auth.uid()) returning id into k;
 return jsonb_build_object('id',k,'prefix',s.club_id::text||'/'||p_team::text||'/'||k::text);
end $$;
revoke all on function public.csf_begin_crest(uuid,uuid) from public,anon;
grant execute on function public.csf_begin_crest(uuid,uuid) to authenticated;

create function public.csf_finish_crest(p_asset uuid,p_user uuid) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare u csf_crest_uploads%rowtype; s csf_seasons%rowtype; e csf_entries%rowtype; prefix text;
begin
 select * into strict u from csf_crest_uploads where id=p_asset and uploaded_by=p_user;
 select * into strict s from csf_seasons where id=u.season_id for update;
 select * into strict e from csf_entries where season_id=s.id and team_id=u.team_id;
 if s.status<>'enrollment' or not public.csf_installed(s.club_id) or
    not exists(select 1 from club_members where user_id=p_user and club_id=s.club_id) or
    not (e.coach_id is not distinct from p_user or (e.cpu and public.is_club_manager(p_user,s.club_id))) then
   raise exception 'Enrollment closed or seat unavailable';
 end if;
 if u.published then return; end if;
 prefix:=s.club_id::text||'/'||u.team_id::text||'/'||u.id::text;
 if (select count(*) from storage.objects where bucket_id='csf-crests' and name in (prefix||'/thumb.png',prefix||'/mark.png'))<>2 then
  raise exception 'Crest upload incomplete'; end if;
 update csf_franchises set identity=identity||jsonb_build_object('crestPath',prefix||'/mark.png') where id=u.team_id and club_id=s.club_id;
 update csf_entries set identity=identity||jsonb_build_object('crestPath',prefix||'/mark.png') where season_id=s.id and team_id=u.team_id;
 update csf_crest_uploads set published=true where id=u.id;
end $$;
revoke all on function public.csf_finish_crest(uuid,uuid) from public,anon,authenticated;
grant execute on function public.csf_finish_crest(uuid,uuid) to service_role;

create function public.csf_read_crest(p_name text) returns boolean language sql stable security definer
set search_path=public,pg_temp as $$
 select exists(select 1 from csf_crest_uploads u where split_part(p_name,'/',3)=u.id::text and u.published
 and public.csf_can_access(u.club_id) and p_name in
 (u.club_id::text||'/'||u.team_id::text||'/'||u.id::text||'/mark.png',
  u.club_id::text||'/'||u.team_id::text||'/'||u.id::text||'/thumb.png'))
$$;
revoke all on function public.csf_read_crest(text) from public,anon;
grant execute on function public.csf_read_crest(text) to authenticated;
create policy "Call Sheet members can see approved league crests" on storage.objects for select to authenticated
using (bucket_id='csf-crests' and public.csf_read_crest(name));
commit;
