-- Publish revision changes only. World and receipt contents stay private.
create table public.landfall_signals (
  club_id uuid primary key references public.landfall_worlds(club_id) on delete cascade,
  rev bigint not null check (rev >= 0)
);
alter table public.landfall_signals enable row level security;
revoke all on public.landfall_signals from public, anon, authenticated;
grant select on public.landfall_signals to authenticated;
drop policy if exists landfall_read_signals on public.landfall_signals;
create policy landfall_read_signals on public.landfall_signals for select to authenticated
  using (public.landfall_access_v1(club_id));

create function public.landfall_signal_v1() returns trigger
language plpgsql security definer set search_path = pg_catalog as $$
begin
  insert into public.landfall_signals(club_id, rev) values (new.club_id, new.rev)
    on conflict (club_id) do update set rev = excluded.rev;
  return new;
end $$;
revoke all on function public.landfall_signal_v1() from public, anon, authenticated;
create trigger landfall_signal after insert or update of rev on public.landfall_worlds
  for each row execute function public.landfall_signal_v1();
insert into public.landfall_signals select club_id, rev from public.landfall_worlds;
alter publication supabase_realtime add table public.landfall_signals;
