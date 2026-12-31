create table if not exists public.fp_portraits (
  edition int not null references public.fp_editions(version),
  actor text not null check(actor in ('klassic','taco','boilon','tony','catalina','darla','slick','donnie')),
  webp bytea not null check(octet_length(webp) between 12 and 262144
    and substring(webp from 1 for 4)=decode('52494646','hex')
    and substring(webp from 9 for 4)=decode('57454250','hex')),
  primary key(edition,actor)
);
alter table public.fp_portraits enable row level security;
revoke all on public.fp_portraits from public,anon,authenticated;
create or replace function public.fp_portrait(p_club uuid,p_actor text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if public.fp_member(p_club) is null then raise exception 'Table unavailable.' using errcode='42501'; end if;
  return (select jsonb_build_object('webp',replace(encode(p.webp,'base64'),chr(10),''))
    from public.fp_portraits p join public.fp_editions e on e.version=p.edition
    where p.edition=coalesce((select edition from public.fp_tables where club_id=p_club),1)
    and p.actor=p_actor and (p.actor in ('klassic','taco','boilon') or exists(
      select from jsonb_array_elements(e.manuscript->'cards') k
      where k->>'id'=p.actor and k->>'kind'='Person' and k->>'stage'='seen')));
end $$;
revoke all on function public.fp_portrait(uuid,text) from public,anon;
grant execute on function public.fp_portrait(uuid,text) to authenticated;
