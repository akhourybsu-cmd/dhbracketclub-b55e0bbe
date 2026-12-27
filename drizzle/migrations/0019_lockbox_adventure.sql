-- DH Lockbox, edition 1. Apply after 20261227100000_lockbox_club_rounds.
-- No player-authored locks, competitive points or prior days are overwritten.
create table if not exists public.lockbox_adventure_books (
  club_id uuid not null references public.clubs(id) on delete cascade,
  member_id uuid not null references auth.users(id) on delete cascade,
  best smallint[] not null default '{}',
  relics integer[] not null default array_fill(0,array[12]),
  last_daily date, daily_stars smallint not null default 0, daily_count integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key(club_id,member_id),
  check (cardinality(best)<=60 and 1<=all(best) and 3>=all(best)),
  check (cardinality(relics)=12 and 0<=all(relics)),
  check (daily_stars between 0 and 3 and daily_count>=0)
);
alter table public.lockbox_adventure_books enable row level security;
revoke all on public.lockbox_adventure_books from anon, authenticated, public;

-- A vault consists of one to three immutable plates. No client-supplied boards.
create table if not exists public.lockbox_edition_one (
  id integer primary key, plates jsonb not null check(jsonb_array_length(plates) between 1 and 3)
);
alter table public.lockbox_edition_one enable row level security;
revoke all on public.lockbox_edition_one from anon, authenticated, public;

-- Replay effective moves, after undo/reset. Return the three-star target only on success.
create or replace function public.lockbox_check_plate(p jsonb, moves jsonb)
returns integer language plpgsql immutable set search_path=pg_catalog as $$
declare
  family text:=p->>0;
  n integer:=(p->>1)::int;
  b integer[]:=array(select jsonb_array_elements_text(p->2)::int);
  goal integer[]:=array(select jsonb_array_elements_text(p->3)::int);
  linked boolean:=(p->>4)::boolean;
  move jsonb; i int; j int; k int; dest int; prev int; tmp int;
  used integer[]; good boolean:=false;
begin
  if jsonb_typeof(moves) is distinct from 'array' or jsonb_array_length(moves) not between 1 and 160
  then raise exception 'Invalid move list'; end if;
  for move in select jsonb_array_elements(moves) loop
    if jsonb_typeof(move)<>'number' or move::text !~ '^[0-9]{1,2}$' then raise exception 'Invalid move'; end if;
    i:=move::text::int+1;
    if i>(case family when 'trail' then n*n when 'mosaic' then 2*n else cardinality(b) end)
    then raise exception 'Move outside lock'; end if;
    case family
    when 'dials' then
      b[i]:=(b[i]+1)%6;
      if linked and i<n then b[i+1]:=(b[i+1]+1)%6; end if;
    when 'trail' then
      prev:=b[cardinality(b)]+1;
      if goal[prev]=3 or goal[i]=0 or i-1=any(b)
        or abs((i-1)/n-(prev-1)/n)+abs((i-1)%n-(prev-1)%n)<>1
      then raise exception 'Broken trail'; end if;
      b:=array_append(b,i-1);
    when 'lamps' then
      for j in 1..n*n loop
        if abs((i-1)/n-(j-1)/n)+abs((i-1)%n-(j-1)%n)<=1 then b[j]:=1-b[j]; end if;
      end loop;
    when 'pipes' then
      if b[i] in (0,15) then raise exception 'Fixed pipe'; end if;
      b[i]:=(b[i]*2)%16+b[i]/8;
    when 'weights' then b[i]:=1-b[i];
    when 'mosaic' then
      -- Rotate one row or column by a single position.
      dest:=case when i<=n then n*i else n*(n-1)+i-n end;
      tmp:=b[dest];
      k:=case when i<=n then 1 else n end;
      for j in 2..n loop b[dest]:=b[dest-k]; dest:=dest-k; end loop;
      b[dest]:=tmp;
    else raise exception 'Unknown lock';
    end case;
  end loop;
  case family
  when 'dials','mosaic' then good:=b=goal;
  when 'lamps' then good:=1=all(b);
  when 'weights' then
    select sum(b[s])=goal[2] and sum(b[s]*goal[s+2])=goal[1] into good from generate_series(1,n) s;
  when 'trail' then good:=goal[b[cardinality(b)]+1]=3 and cardinality(b)=cardinality(array_remove(goal,0));
  when 'pipes' then
    i:=goal[1]*n+1; dest:=goal[2]*n+n;
    if (b[i]&8)>0 and (b[dest]&2)>0 then
      used:=array[i]; k:=1;
      while k<=cardinality(used) loop
        i:=used[k]; k:=k+1;
        for j in 0..3 loop
          tmp:=i+(array[-n,1,n,-1])[j+1];
          if tmp between 1 and n*n and not tmp=any(used)
            and abs((tmp-1)/n-(i-1)/n)+abs((tmp-1)%n-(i-1)%n)=1
            and (b[i]&(1<<j))>0 and (b[tmp]&(1<<((j+2)%4)))>0
          then used:=array_append(used,tmp); end if;
        end loop;
      end loop;
      good:=dest=any(used);
    end if;
  end case;
  if good is not true then raise exception 'Unfinished lock'; end if;
  return (p->>5)::int;
end $$;
revoke all on function public.lockbox_check_plate(jsonb,jsonb) from anon,authenticated,public;

-- The database owns the day, prior level requirement and best results.
-- Repeating an accepted route only improves its stars. Daily rewards are
-- serialized on the same member row with their date as the idempotency key.
create or replace function public.lockbox_adventure_v1(p_club uuid,p_member uuid,
  p_level integer default null,p_day date default null,p_moves jsonb default null)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
  book public.lockbox_adventure_books;
  today date; d int; period int; slot int; i int; face int; vault jsonb:='[]';
  reward int; score int; par int:=0; steps int:=0;
begin
  if auth.uid() is null or auth.uid() is distinct from p_member or not public.lockbox_enabled_v1(p_club)
  then raise exception 'Lockbox requires active membership'; end if;
  if p_level is not null then
    if p_level not between 0 and 60 or p_moves is null or pg_column_size(p_moves)>24576
    then raise exception 'Invalid vault'; end if;
    insert into public.lockbox_adventure_books(club_id,member_id) values(p_club,p_member) on conflict do nothing;
    select * into book from public.lockbox_adventure_books where club_id=p_club and member_id=p_member for update;
  else
    select * into book from public.lockbox_adventure_books where club_id=p_club and member_id=p_member;
  end if;
  today:=(clock_timestamp() at time zone 'America/New_York')::date;
  if p_level is not null then
    if p_level=0 then
      if today is distinct from p_day then raise exception 'A new daily vault is ready'; end if;
      d:=today-date '1970-01-01';
      for i in 0..2 loop
        period:=(array[1,48,384])[i+1];
        face:=(d+2*i+case when i=1 then (d/6)%2 else 0 end)%6;
        slot:=1000+48*i+8*face+(d/6+case when i=0 then 0 else d/period end)%8;
        vault:=vault||(select plates from public.lockbox_edition_one where id=slot);
      end loop;
      if book.last_daily is distinct from today then reward:=1+d%12; end if;
    else
      if p_level>cardinality(book.best)+1 then raise exception 'Previous vault is locked'; end if;
      select plates into vault from public.lockbox_edition_one where id=p_level;
      if p_level%5=0 and book.best[p_level] is null then reward:=p_level/5; end if;
    end if;
    if vault is null or jsonb_typeof(p_moves) is distinct from 'array'
        or jsonb_array_length(p_moves)<>jsonb_array_length(vault)
    then raise exception 'Incorrect layer count'; end if;
    for i in 0..jsonb_array_length(vault)-1 loop
      par:=par+public.lockbox_check_plate(vault->i,p_moves->i);
      steps:=steps+jsonb_array_length(p_moves->i);
    end loop;
    score:=case when steps<=par then 3 when steps<=par+greatest(2,par/2) then 2 else 1 end;
    if reward is not null then book.relics[reward]:=book.relics[reward]+1; end if;
    if p_level=0 then
      book.daily_count:=book.daily_count+case when reward is null then 0 else 1 end;
      book.last_daily:=today;
      book.daily_stars:=case when reward is null then greatest(score,book.daily_stars) else score end;
    else
      book.best[p_level]:=greatest(coalesce(book.best[p_level],0),score);
    end if;
    update public.lockbox_adventure_books set best=book.best,relics=book.relics,
      daily_count=book.daily_count,daily_stars=book.daily_stars,last_daily=book.last_daily,
      updated_at=now() where club_id=p_club and member_id=p_member;
  end if;
  return jsonb_build_object('day',today,'remaining',ceil(extract(epoch from
     (((today+1)::timestamp at time zone 'America/New_York')-clock_timestamp()))),
    'best',coalesce(book.best,'{}'::smallint[]),'relics',coalesce(book.relics,array_fill(0,array[12])),
    'today',case when book.last_daily=today then book.daily_stars else 0 end,
    'dailyCount',coalesce(book.daily_count,0),'award',reward-1,'score',score);
end $$;
revoke all on function public.lockbox_adventure_v1(uuid,uuid,integer,date,jsonb) from public,anon;
grant execute on function public.lockbox_adventure_v1(uuid,uuid,integer,date,jsonb) to authenticated;

-- BEGIN GENERATED EDITION 1
insert into public.lockbox_edition_one(id,plates) values
(1,'[["dials",3,[4,4,2],[5,0,4],false,5]]'),
(2,'[["trail",3,[8],[1,3,0,1,1,1,1,1,2],false,7]]'),
(3,'[["lamps",3,[0,1,1,0,1,1,1,0,0],[],false,2]]'),
(4,'[["pipes",3,[3,6,0,12,3,10,0,0,0],[1,1],false,3]]'),
(5,'[["weights",6,[0,0,0,0,0,0],[5,2,8,5,4,3,7,1],false,2],["dials",3,[0,4,0],[1,0,2],false,5]]'),
(6,'[["mosaic",3,[1,0,0,2,0,1,2,2,1],[2,1,0,0,0,1,2,2,1],false,2]]'),
(7,'[["dials",3,[2,4,2],[4,5,4],false,5]]'),
(8,'[["trail",3,[4],[0,3,1,1,2,1,1,1,1],false,7]]'),
(9,'[["lamps",3,[1,1,0,0,0,1,1,1,1],[],false,2]]'),
(10,'[["pipes",3,[0,0,3,0,0,10,10,5,9],[2,0],false,3],["mosaic",3,[1,1,2,2,1,0,0,2,0],[2,2,1,2,1,0,0,1,0],false,2],["trail",3,[0],[2,1,1,1,1,1,3,1,1],false,8]]'),
(11,'[["weights",6,[0,0,0,0,0,0],[11,2,7,4,6,10,8,5],false,2]]'),
(12,'[["mosaic",3,[1,2,0,1,1,0,2,2,0],[0,1,2,0,2,1,2,1,0],false,3]]'),
(13,'[["dials",3,[5,5,2],[2,2,5],false,9]]'),
(14,'[["trail",3,[4],[1,1,3,1,2,1,1,1,1],false,8]]'),
(15,'[["lamps",3,[1,1,0,0,1,1,0,1,0],[],false,3],["weights",6,[0,0,0,0,0,0],[10,2,8,10,4,3,5,6],false,2]]'),
(16,'[["pipes",3,[0,0,0,6,5,3,9,0,9],[2,2],false,4]]'),
(17,'[["weights",6,[0,0,0,0,0,0],[13,2,8,2,10,3,7,5],false,2]]'),
(18,'[["mosaic",3,[1,2,1,1,0,0,2,0,2],[2,1,1,1,0,2,2,0,0],false,3]]'),
(19,'[["dials",3,[3,5,2],[0,1,5],false,8]]'),
(20,'[["trail",3,[7],[1,1,1,1,0,1,1,2,3],false,7],["pipes",3,[0,6,9,6,9,3,9,0,0],[2,1],false,3],["mosaic",3,[1,1,2,0,2,2,0,0,1],[1,1,2,2,1,2,0,0,0],false,3]]'),
(21,'[["lamps",4,[0,1,1,0,1,0,0,1,0,1,1,0,0,0,0,0],[],false,4]]'),
(22,'[["pipes",4,[5,6,5,12,5,5,12,10,0,9,10,10,0,9,6,3],[1,0],false,14]]'),
(23,'[["weights",9,[0,0,0,0,0,0,0,0,0],[25,3,6,3,9,10,11,5,14,2,8],false,3]]'),
(24,'[["mosaic",3,[2,0,2,0,1,1,2,0,1],[2,1,2,1,2,0,1,0,0],false,4]]'),
(25,'[["dials",3,[0,5,2],[1,5,0],true,11],["lamps",4,[1,0,1,1,0,0,0,1,0,1,1,0,1,1,1,0],[],false,4]]'),
(26,'[["trail",4,[3],[1,1,1,2,1,1,1,1,1,1,0,1,3,1,1,1],false,14]]'),
(27,'[["lamps",4,[1,0,1,1,1,0,0,1,1,1,0,1,1,1,0,0],[],false,4]]'),
(28,'[["pipes",4,[10,10,9,3,12,5,6,10,10,5,5,12,6,12,9,9],[3,2],false,16]]'),
(29,'[["weights",9,[0,0,0,0,0,0,0,0,0],[19,3,14,5,11,12,3,2,4,6,8],false,3]]'),
(30,'[["mosaic",3,[0,2,1,1,2,2,1,0,0],[1,0,2,2,1,0,1,0,2],false,4],["trail",4,[11],[1,1,0,0,1,3,1,1,1,0,1,2,1,1,1,0],false,11],["pipes",4,[0,6,12,9,12,9,6,12,3,12,3,10,12,0,3,12],[2,0],false,17]]'),
(31,'[["dials",4,[3,5,2,1],[0,1,2,1],true,14],["lamps",4,[1,0,0,0,1,0,1,1,1,0,1,0,1,0,1,1],[],false,5]]'),
(32,'[["trail",4,[6],[1,1,3,1,1,1,2,1,1,1,0,1,0,1,1,1],false,13],["pipes",4,[6,6,3,9,6,3,10,12,9,0,10,3,0,9,6,6],[0,2],false,17]]'),
(33,'[["lamps",4,[1,1,0,0,0,0,1,0,0,1,0,0,1,1,0,0],[],false,5],["weights",9,[0,0,0,0,0,0,0,0,0],[34,3,5,13,9,7,3,15,6,14,4],false,3]]'),
(34,'[["pipes",4,[12,12,0,9,9,6,9,12,10,9,9,5,12,9,12,5],[3,3],false,12],["mosaic",4,[1,3,2,1,2,2,1,0,3,0,0,1,2,3,3,0],[1,3,3,2,3,0,1,2,3,2,1,1,2,0,0,0],false,5]]'),
(35,'[["weights",9,[0,0,0,0,0,0,0,0,0],[28,3,3,4,9,13,5,6,2,11,8],false,3],["dials",4,[5,5,0,5],[2,3,4,5],true,10]]'),
(36,'[["mosaic",4,[0,3,1,3,0,0,2,2,1,2,2,1,0,3,3,1],[0,3,3,1,3,0,0,1,1,1,2,2,2,0,2,3],false,5],["trail",4,[4],[1,1,0,3,2,1,1,1,1,1,1,1,1,1,1,1],false,14]]'),
(37,'[["dials",4,[1,5,1,2],[2,5,3,1],true,11],["lamps",4,[1,1,0,0,1,1,1,1,0,0,0,1,1,1,1,1],[],false,5]]'),
(38,'[["trail",4,[11],[0,3,1,1,1,1,1,1,1,1,1,2,1,1,1,1],false,14],["pipes",4,[0,5,0,12,0,3,3,10,5,3,6,10,9,6,10,12],[2,0],false,12]]'),
(39,'[["lamps",4,[1,1,1,1,0,0,1,1,1,1,0,0,0,0,0,0],[],false,5],["weights",9,[0,0,0,0,0,0,0,0,0],[38,3,17,3,12,16,11,8,13,14,9],false,3]]'),
(40,'[["pipes",4,[10,12,0,6,3,12,5,12,9,6,5,10,6,0,12,9],[3,3],false,12],["mosaic",4,[0,2,2,3,3,1,0,2,1,2,1,0,3,0,3,1],[3,0,1,2,3,0,0,2,1,2,1,2,3,0,3,1],false,5],["trail",4,[10],[1,3,0,0,1,1,1,1,1,1,2,1,1,1,1,1],false,13]]'),
(41,'[["weights",9,[0,0,0,0,0,0,0,0,0],[56,4,8,11,14,20,17,10,9,16,19],false,4],["dials",4,[2,0,5,0],[1,0,5,4],true,16]]'),
(42,'[["mosaic",4,[3,0,2,0,1,2,1,3,1,1,0,3,2,0,3,2],[2,0,0,2,1,2,3,3,1,1,0,3,3,2,1,0],false,6],["trail",5,[10],[1,1,1,0,0,1,0,1,1,1,2,0,0,3,1,1,1,1,1,1,1,1,1,1,1],false,19]]'),
(43,'[["dials",4,[4,0,1,3],[1,4,1,1],true,14],["lamps",5,[1,1,1,1,1,1,1,1,1,1,1,0,1,0,1,1,1,1,1,1,1,0,1,0,1],[],false,6]]'),
(44,'[["trail",5,[10],[1,1,1,1,1,1,1,1,1,3,2,1,1,1,0,0,0,1,1,1,0,0,1,1,1],false,19],["pipes",5,[0,9,9,6,12,6,0,5,10,10,12,9,10,10,10,5,10,10,6,9,9,9,12,0,0],[1,0],false,24]]'),
(45,'[["lamps",5,[1,1,1,0,1,1,1,1,0,0,1,1,0,0,1,0,1,0,0,0,1,1,1,1,1],[],false,6],["weights",9,[0,0,0,0,0,0,0,0,0],[42,4,4,19,5,14,20,18,6,9,8],false,4]]'),
(46,'[["pipes",5,[0,9,0,12,3,0,6,3,3,3,5,9,9,12,9,6,12,9,3,0,6,10,12,0,5],[2,0],false,10],["mosaic",4,[2,1,1,1,1,3,2,3,0,0,2,3,3,0,0,2],[2,2,0,1,3,3,1,3,1,1,0,2,3,0,2,0],false,6]]'),
(47,'[["weights",9,[0,0,0,0,0,0,0,0,0],[30,4,20,8,15,19,7,13,6,9,3],false,4],["dials",4,[5,0,5,1],[2,4,2,5],true,8]]'),
(48,'[["mosaic",4,[3,0,3,3,2,1,1,2,1,1,0,2,0,2,0,3],[0,0,1,3,3,2,0,3,0,2,1,1,2,2,1,3],false,6],["trail",5,[7],[1,1,1,1,1,1,1,2,0,1,1,1,1,1,1,0,1,1,1,1,0,3,0,1,1],false,20]]'),
(49,'[["dials",4,[2,0,1,4],[3,2,4,2],true,6],["lamps",5,[0,0,1,1,0,0,1,1,0,1,1,1,1,1,0,1,1,1,1,0,1,0,0,1,0],[],false,6]]'),
(50,'[["trail",5,[10],[1,3,0,0,0,1,1,1,1,1,2,0,1,1,1,1,1,1,1,1,1,1,1,1,0],false,19],["pipes",5,[9,10,0,0,12,5,3,12,10,10,12,3,10,0,0,9,5,10,9,12,9,6,3,5,5],[3,1],false,16],["mosaic",4,[1,3,0,2,2,2,3,0,0,1,3,0,3,1,1,2],[2,1,3,0,0,2,1,3,0,2,1,3,3,0,1,2],false,6]]'),
(51,'[["lamps",5,[1,0,0,0,1,1,1,0,1,1,0,1,1,1,1,1,0,0,1,0,1,1,0,1,0],[],false,7],["weights",9,[0,0,0,0,0,0,0,0,0],[58,4,16,14,11,21,10,8,7,23,19],false,4]]'),
(52,'[["pipes",5,[3,10,9,0,3,10,12,12,5,10,12,6,5,10,10,5,5,3,3,10,6,5,12,12,6],[0,0],false,20],["mosaic",4,[1,3,0,2,1,2,0,3,1,0,2,2,0,3,1,3],[2,0,3,3,2,1,2,0,0,1,0,3,2,1,3,1],false,7]]'),
(53,'[["weights",9,[0,0,0,0,0,0,0,0,0],[59,4,20,11,1,23,16,13,18,21,9],false,4],["dials",4,[3,0,5,2],[4,3,5,4],true,11]]'),
(54,'[["mosaic",4,[2,2,3,2,1,0,3,2,3,1,0,1,1,3,0,0],[3,2,0,2,1,3,1,2,0,1,2,3,1,3,0,0],false,7],["trail",5,[5],[0,1,1,1,1,2,1,1,1,1,1,1,1,1,1,1,3,0,0,1,1,1,1,1,1],false,21]]'),
(55,'[["dials",4,[5,0,1,5],[3,5,0,1],true,13],["lamps",5,[0,1,1,1,0,1,0,1,0,0,1,1,1,0,1,1,1,1,1,0,0,0,1,1,0],[],false,7]]'),
(56,'[["trail",5,[16],[0,1,1,1,1,0,1,1,1,1,1,1,3,1,0,1,2,0,1,1,1,1,1,1,1],false,20],["pipes",5,[10,6,12,9,5,6,9,6,0,9,10,3,6,12,10,6,6,5,10,10,6,6,12,6,12],[1,1],false,19]]'),
(57,'[["lamps",5,[0,0,0,1,1,1,1,1,1,1,1,1,0,0,1,0,0,0,0,0,1,0,0,1,1],[],false,7],["weights",9,[0,0,0,0,0,0,0,0,0],[45,4,15,1,9,8,7,2,18,11,19],false,4]]'),
(58,'[["pipes",5,[10,3,0,9,3,9,9,12,0,10,10,5,10,12,3,5,12,10,10,0,3,5,9,6,3],[3,0],false,18],["mosaic",4,[3,1,2,2,2,0,0,2,3,0,1,1,3,3,1,0],[1,3,1,0,0,3,2,0,2,0,1,2,2,3,3,1],false,7]]'),
(59,'[["weights",9,[0,0,0,0,0,0,0,0,0],[52,4,11,2,6,23,4,5,21,8,17],false,4],["dials",4,[0,0,5,3],[4,0,2,5],true,8]]'),
(60,'[["mosaic",4,[1,2,2,2,0,2,3,0,3,3,1,0,0,3,1,1],[0,2,0,2,1,2,3,0,0,3,2,1,3,1,1,3],false,7],["trail",5,[18],[1,1,1,1,1,1,3,1,1,1,1,1,1,1,1,1,1,0,2,1,0,1,1,1,1],false,22],["pipes",5,[6,5,3,6,6,12,3,10,10,10,9,12,6,10,9,9,12,5,5,10,9,3,6,3,12],[2,2],false,19]]'),
(1000,'[["dials",3,[1,1,4],[4,4,1],false,9]]'),
(1001,'[["dials",3,[4,4,2],[0,5,5],false,6]]'),
(1002,'[["dials",3,[2,1,5],[3,3,2],false,6]]'),
(1003,'[["dials",3,[5,4,3],[2,1,0],false,9]]'),
(1004,'[["dials",3,[3,1,1],[5,4,4],false,8]]'),
(1005,'[["dials",3,[1,4,5],[2,5,2],false,5]]'),
(1006,'[["dials",3,[4,1,3],[1,3,0],false,8]]'),
(1007,'[["dials",3,[2,4,1],[4,1,4],false,8]]'),
(1008,'[["trail",3,[8],[1,1,1,1,1,1,3,1,2],false,8]]'),
(1009,'[["trail",3,[5],[1,1,0,1,1,2,1,1,3],false,7]]'),
(1010,'[["trail",3,[8],[1,1,1,1,0,3,1,1,2],false,7]]'),
(1011,'[["trail",3,[4],[1,3,0,1,2,1,1,1,1],false,7]]'),
(1012,'[["trail",3,[2],[1,3,2,1,1,1,1,1,0],false,7]]'),
(1013,'[["trail",3,[8],[1,1,1,3,1,1,0,1,2],false,7]]'),
(1014,'[["trail",3,[4],[1,1,1,1,2,1,1,1,3],false,8]]'),
(1015,'[["trail",3,[1],[3,2,1,1,0,1,1,1,1],false,7]]'),
(1016,'[["lamps",3,[1,0,1,0,1,1,0,0,1],[],false,3]]'),
(1017,'[["lamps",3,[0,1,1,1,0,1,1,1,0],[],false,3]]'),
(1018,'[["lamps",3,[0,0,0,1,0,0,0,0,0],[],false,3]]'),
(1019,'[["lamps",3,[0,1,0,0,0,0,0,0,0],[],false,3]]'),
(1020,'[["lamps",3,[0,1,0,0,0,0,0,1,0],[],false,3]]'),
(1021,'[["lamps",3,[0,0,0,0,1,0,0,0,1],[],false,3]]'),
(1022,'[["lamps",3,[1,1,0,0,1,0,1,1,1],[],false,3]]'),
(1023,'[["lamps",3,[1,0,1,0,0,0,1,1,1],[],false,3]]'),
(1024,'[["pipes",3,[12,12,0,12,9,10,0,0,0],[1,1],false,5]]'),
(1025,'[["pipes",3,[6,6,10,5,5,0,12,9,0],[0,0],false,3]]'),
(1026,'[["pipes",3,[3,12,6,5,12,3,9,0,0],[2,0],false,6]]'),
(1027,'[["pipes",3,[12,0,0,10,12,5,12,3,0],[0,1],false,10]]'),
(1028,'[["pipes",3,[0,9,10,12,6,0,12,0,0],[2,0],false,8]]'),
(1029,'[["pipes",3,[6,12,0,6,10,0,0,9,5],[1,2],false,5]]'),
(1030,'[["pipes",3,[9,9,3,10,6,12,3,0,0],[2,0],false,14]]'),
(1031,'[["pipes",3,[0,3,5,12,10,0,9,12,0],[1,0],false,5]]'),
(1032,'[["weights",6,[0,0,0,0,0,0],[16,2,7,10,6,11,5,1],false,2]]'),
(1033,'[["weights",6,[0,0,0,0,0,0],[10,2,8,2,3,10,7,1],false,2]]'),
(1034,'[["weights",6,[0,0,0,0,0,0],[18,2,10,9,11,7,8,1],false,2]]'),
(1035,'[["weights",6,[0,0,0,0,0,0],[7,2,4,5,3,2,6,7],false,2]]'),
(1036,'[["weights",6,[0,0,0,0,0,0],[4,2,11,8,10,3,9,1],false,2]]'),
(1037,'[["weights",6,[0,0,0,0,0,0],[11,2,6,9,11,5,7,1],false,2]]'),
(1038,'[["weights",6,[0,0,0,0,0,0],[12,2,4,3,10,7,11,1],false,2]]'),
(1039,'[["weights",6,[0,0,0,0,0,0],[6,2,3,9,4,2,6,8],false,2]]'),
(1040,'[["mosaic",3,[2,1,2,0,0,1,1,0,2],[1,1,2,0,2,0,1,0,2],false,3]]'),
(1041,'[["mosaic",3,[0,1,0,0,2,1,2,1,2],[0,0,1,1,1,2,2,0,2],false,3]]'),
(1042,'[["mosaic",3,[2,0,2,0,1,2,1,0,1],[2,2,1,0,0,1,1,0,2],false,3]]'),
(1043,'[["mosaic",3,[1,2,2,1,2,0,0,1,0],[0,2,1,1,2,2,0,1,0],false,3]]'),
(1044,'[["mosaic",3,[1,1,2,0,0,1,2,2,0],[2,1,1,1,2,0,0,2,0],false,3]]'),
(1045,'[["mosaic",3,[1,2,1,0,0,2,0,1,2],[2,1,1,0,1,2,0,0,2],false,3]]'),
(1046,'[["mosaic",3,[2,1,1,0,2,2,0,0,1],[1,2,1,1,0,2,0,0,2],false,3]]'),
(1047,'[["mosaic",3,[2,0,0,1,0,2,2,1,1],[1,2,0,1,0,0,1,2,2],false,3]]'),
(1048,'[["dials",4,[4,2,2,0],[1,1,2,1],true,12]]'),
(1049,'[["dials",4,[1,5,0,4],[5,5,5,5],true,13]]'),
(1050,'[["dials",4,[5,2,4,2],[4,3,2,3],true,14]]'),
(1051,'[["dials",4,[3,5,2,0],[4,2,3,0],true,9]]'),
(1052,'[["dials",4,[0,2,0,5],[3,1,0,0],true,12]]'),
(1053,'[["dials",4,[4,5,4,3],[2,5,3,4],true,13]]'),
(1054,'[["dials",4,[1,3,2,1],[0,4,5,1],true,13]]'),
(1055,'[["dials",4,[5,0,0,5],[1,4,1,5],true,10]]'),
(1056,'[["trail",4,[7],[1,1,1,0,1,3,1,2,1,1,1,1,0,0,1,1],false,12]]'),
(1057,'[["trail",4,[1],[3,2,0,0,1,1,0,0,1,1,1,1,1,1,1,1],false,11]]'),
(1058,'[["trail",4,[10],[1,1,1,0,1,0,1,3,1,1,2,1,0,1,1,1],false,12]]'),
(1059,'[["trail",4,[9],[1,1,1,1,1,0,0,1,1,2,1,1,1,3,0,0],false,11]]'),
(1060,'[["trail",4,[13],[1,1,1,1,1,1,1,1,1,1,3,0,1,2,0,0],false,12]]'),
(1061,'[["trail",4,[7],[1,1,1,1,1,1,1,2,1,1,1,0,1,1,1,3],false,14]]'),
(1062,'[["trail",4,[2],[1,1,2,1,1,1,3,1,1,0,0,1,1,1,1,1],false,13]]'),
(1063,'[["trail",4,[15],[0,1,1,0,3,1,1,1,1,1,0,1,1,1,0,2],false,11]]'),
(1064,'[["lamps",4,[0,0,0,0,1,1,0,0,0,0,1,1,1,1,1,1],[],false,5]]'),
(1065,'[["lamps",4,[0,1,1,0,0,0,0,1,1,0,1,0,1,0,0,0],[],false,5]]'),
(1066,'[["lamps",4,[1,0,0,0,1,1,1,0,1,1,0,1,0,1,0,1],[],false,5]]'),
(1067,'[["lamps",4,[1,0,0,1,1,0,1,0,0,1,1,0,0,0,1,0],[],false,5]]'),
(1068,'[["lamps",4,[1,0,1,0,0,1,1,0,1,1,1,0,0,0,0,0],[],false,5]]'),
(1069,'[["lamps",4,[0,1,0,0,1,1,0,1,0,0,0,0,0,0,1,1],[],false,5]]'),
(1070,'[["lamps",4,[1,0,1,0,1,1,0,0,0,0,0,0,0,1,1,1],[],false,5]]'),
(1071,'[["lamps",4,[1,0,1,0,1,1,1,1,1,0,0,0,0,1,1,0],[],false,5]]'),
(1072,'[["pipes",4,[6,3,0,0,10,3,6,12,6,12,3,5,6,5,6,9],[3,2],false,6]]'),
(1073,'[["pipes",4,[9,3,3,10,5,10,3,3,3,10,10,5,9,9,12,12],[2,3],false,17]]'),
(1074,'[["pipes",4,[9,5,12,5,5,3,5,6,6,5,9,9,12,9,9,9],[0,0],false,11]]'),
(1075,'[["pipes",4,[9,6,5,5,5,6,9,9,5,5,10,10,12,6,9,6],[3,1],false,17]]'),
(1076,'[["pipes",4,[6,3,0,12,12,6,3,0,6,12,3,5,12,12,6,9],[1,2],false,9]]'),
(1077,'[["pipes",4,[9,12,9,3,10,10,10,5,10,6,9,10,9,0,6,9],[3,3],false,15]]'),
(1078,'[["pipes",4,[9,5,9,9,6,12,6,5,5,9,10,10,5,0,12,3],[2,0],false,14]]'),
(1079,'[["pipes",4,[5,12,5,9,12,10,10,3,10,10,12,3,5,6,9,0],[0,1],false,13]]'),
(1080,'[["weights",9,[0,0,0,0,0,0,0,0,0],[30,3,17,6,14,16,12,2,9,8,4],false,3]]'),
(1081,'[["weights",9,[0,0,0,0,0,0,0,0,0],[30,3,9,15,12,8,17,10,1,2,4],false,3]]'),
(1082,'[["weights",9,[0,0,0,0,0,0,0,0,0],[19,3,14,9,6,1,2,12,17,13,3],false,3]]'),
(1083,'[["weights",9,[0,0,0,0,0,0,0,0,0],[32,3,4,16,15,12,17,11,1,14,2],false,3]]'),
(1084,'[["weights",9,[0,0,0,0,0,0,0,0,0],[41,3,3,12,9,4,14,6,15,8,13],false,3]]'),
(1085,'[["weights",9,[0,0,0,0,0,0,0,0,0],[17,3,17,6,4,14,5,8,9,2,13],false,3]]'),
(1086,'[["weights",9,[0,0,0,0,0,0,0,0,0],[38,3,11,17,1,2,16,3,10,13,15],false,3]]'),
(1087,'[["weights",9,[0,0,0,0,0,0,0,0,0],[33,3,14,10,11,1,12,15,2,6,9],false,3]]'),
(1088,'[["mosaic",4,[3,0,3,2,1,0,3,1,0,1,2,1,2,0,2,3],[3,2,3,0,1,0,3,2,1,0,3,1,2,0,1,2],false,5]]'),
(1089,'[["mosaic",4,[0,2,2,3,2,1,3,1,3,1,0,0,2,0,3,1],[3,0,0,2,1,2,3,2,0,3,1,1,2,0,3,1],false,5]]'),
(1090,'[["mosaic",4,[0,2,0,3,1,3,0,1,1,1,2,0,2,3,3,2],[0,2,3,2,0,3,1,0,0,1,3,1,2,3,1,2],false,5]]'),
(1091,'[["mosaic",4,[0,2,1,0,2,1,3,3,1,2,2,3,1,0,3,0],[0,0,1,0,0,2,2,1,1,3,2,3,3,1,2,3],false,5]]'),
(1092,'[["mosaic",4,[1,2,3,1,3,0,1,0,3,0,2,2,0,3,2,1],[1,0,3,1,1,0,2,0,3,1,2,2,3,0,3,2],false,5]]'),
(1093,'[["mosaic",4,[1,2,2,1,0,3,0,1,0,2,3,1,0,2,3,3],[1,0,2,2,1,1,2,3,0,0,3,1,0,2,3,3],false,5]]'),
(1094,'[["mosaic",4,[2,1,0,2,1,1,2,2,3,1,3,0,3,0,3,0],[3,0,1,0,2,1,2,2,0,2,1,3,3,1,3,0],false,5]]'),
(1095,'[["mosaic",4,[0,2,0,0,1,3,2,0,1,2,3,1,1,3,3,2],[0,2,3,2,0,1,3,0,3,1,1,0,1,3,2,2],false,5]]'),
(1096,'[["dials",4,[1,4,1,2],[0,1,4,0],true,19]]'),
(1097,'[["dials",4,[4,1,5,0],[5,0,1,5],true,10]]'),
(1098,'[["dials",4,[2,4,3,4],[5,5,4,3],true,12]]'),
(1099,'[["dials",4,[0,1,1,2],[4,3,0,0],true,12]]'),
(1100,'[["dials",4,[3,4,5,1],[2,1,2,4],true,18]]'),
(1101,'[["dials",4,[1,1,3,5],[3,1,5,2],true,15]]'),
(1102,'[["dials",4,[4,4,1,3],[1,5,1,1],true,11]]'),
(1103,'[["dials",4,[2,1,5,1],[0,3,4,5],true,12]]'),
(1104,'[["trail",5,[24],[1,1,1,1,1,1,1,1,1,1,1,3,0,1,1,1,0,0,1,1,1,1,1,1,2],false,21]]'),
(1105,'[["trail",5,[14],[0,1,1,3,1,0,1,1,1,1,0,1,1,1,2,0,1,1,1,1,0,1,1,1,1],false,19]]'),
(1106,'[["trail",5,[4],[1,1,0,0,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0,0,0,3,1],false,19]]'),
(1107,'[["trail",5,[14],[1,1,1,0,0,1,1,1,1,0,1,1,1,1,2,1,0,3,1,1,1,1,1,1,0],false,19]]'),
(1108,'[["trail",5,[8],[1,1,1,1,0,1,1,1,2,0,1,1,1,0,3,1,1,1,1,1,1,1,1,1,0],false,20]]'),
(1109,'[["trail",5,[13],[1,1,1,1,3,1,1,1,1,1,0,1,1,2,1,1,1,1,1,1,1,1,1,0,0],false,21]]'),
(1110,'[["trail",5,[12],[0,0,3,1,0,1,1,0,1,1,1,1,2,1,1,1,1,1,1,1,1,1,1,1,1],false,20]]'),
(1111,'[["trail",5,[0],[2,1,1,1,1,1,1,1,1,1,1,0,1,1,0,1,1,1,1,3,1,1,0,0,0],false,19]]'),
(1112,'[["lamps",5,[0,1,1,0,0,1,1,1,1,1,0,0,0,1,1,0,1,1,0,1,1,0,1,0,0],[],false,7]]'),
(1113,'[["lamps",5,[0,0,0,0,1,1,1,0,1,0,0,0,1,0,0,1,0,1,0,0,0,1,1,1,1],[],false,7]]'),
(1114,'[["lamps",5,[1,0,1,1,1,1,1,0,0,1,1,0,1,1,0,0,1,0,1,1,0,0,0,1,0],[],false,7]]'),
(1115,'[["lamps",5,[0,0,1,1,1,0,0,0,0,1,0,1,1,1,0,1,1,0,0,0,0,0,0,0,0],[],false,7]]'),
(1116,'[["lamps",5,[1,1,0,0,1,0,0,0,1,1,1,1,0,1,1,1,0,0,1,1,0,0,0,0,1],[],false,7]]'),
(1117,'[["lamps",5,[1,1,0,1,1,0,1,0,1,1,1,1,1,1,1,0,1,0,0,0,0,0,0,1,1],[],false,7]]'),
(1118,'[["lamps",5,[1,0,1,1,0,0,0,0,1,0,0,1,0,0,1,1,0,0,1,1,0,0,1,1,1],[],false,7]]'),
(1119,'[["lamps",5,[0,1,0,0,1,0,0,1,0,1,0,1,0,1,0,0,0,0,0,0,0,0,1,0,0],[],false,7]]'),
(1120,'[["pipes",5,[9,9,10,5,9,3,10,0,0,10,6,10,9,3,10,10,10,0,10,10,12,9,3,10,12],[2,4],false,18]]'),
(1121,'[["pipes",5,[9,12,3,5,0,12,9,10,3,5,0,5,6,12,9,10,12,5,12,5,10,10,9,12,9],[0,4],false,19]]'),
(1122,'[["pipes",5,[0,10,0,0,9,12,0,12,9,6,6,3,5,9,12,12,10,0,6,3,12,12,10,9,3],[3,4],false,14]]'),
(1123,'[["pipes",5,[5,12,5,6,0,12,10,6,5,10,3,6,0,10,0,5,5,0,5,3,10,5,3,6,5],[1,4],false,13]]'),
(1124,'[["pipes",5,[9,6,0,12,12,0,12,3,10,10,12,5,0,10,10,12,12,9,5,10,5,6,6,12,3],[4,4],false,21]]'),
(1125,'[["pipes",5,[0,0,6,9,0,0,6,5,3,10,0,10,6,12,3,9,10,0,3,12,5,12,0,10,0],[4,3],false,13]]'),
(1126,'[["pipes",5,[6,9,6,0,12,10,10,6,9,12,10,10,5,10,12,10,10,0,3,3,6,12,3,12,12],[0,4],false,25]]'),
(1127,'[["pipes",5,[12,0,5,3,0,5,3,9,9,3,6,3,12,9,0,3,3,9,0,6,5,5,9,5,5],[3,4],false,11]]'),
(1128,'[["weights",9,[0,0,0,0,0,0,0,0,0],[73,4,20,10,19,1,11,23,2,14,16],false,4]]'),
(1129,'[["weights",9,[0,0,0,0,0,0,0,0,0],[43,4,16,8,15,5,23,6,14,17,9],false,4]]'),
(1130,'[["weights",9,[0,0,0,0,0,0,0,0,0],[44,4,6,7,3,12,9,8,4,17,2],false,4]]'),
(1131,'[["weights",9,[0,0,0,0,0,0,0,0,0],[46,4,3,16,17,22,10,19,5,6,13],false,4]]'),
(1132,'[["weights",9,[0,0,0,0,0,0,0,0,0],[41,4,5,13,4,3,17,21,9,2,12],false,4]]'),
(1133,'[["weights",9,[0,0,0,0,0,0,0,0,0],[66,4,17,20,10,14,23,18,16,7,8],false,4]]'),
(1134,'[["weights",9,[0,0,0,0,0,0,0,0,0],[47,4,7,6,12,23,21,10,14,4,9],false,4]]'),
(1135,'[["weights",9,[0,0,0,0,0,0,0,0,0],[39,4,12,3,16,6,17,7,9,8,19],false,4]]'),
(1136,'[["mosaic",4,[3,0,0,2,2,1,1,1,0,3,0,3,2,1,2,3],[3,1,0,2,1,1,2,2,3,1,0,0,3,2,0,3],false,7]]'),
(1137,'[["mosaic",4,[3,2,1,0,0,2,1,3,1,2,0,2,3,0,3,1],[1,3,0,3,0,3,2,2,3,1,0,1,2,2,0,1],false,7]]'),
(1138,'[["mosaic",4,[3,1,0,3,0,1,1,3,2,0,1,2,3,0,2,2],[2,3,3,0,3,1,0,0,2,0,1,1,3,2,1,2],false,7]]'),
(1139,'[["mosaic",4,[0,3,2,1,2,2,3,2,0,1,0,1,3,1,3,0],[1,3,2,0,3,2,2,2,0,1,0,3,3,1,0,1],false,7]]'),
(1140,'[["mosaic",4,[0,2,3,3,1,3,3,2,1,2,2,1,0,0,0,1],[1,2,0,0,3,0,3,3,3,2,1,2,1,1,0,2],false,7]]'),
(1141,'[["mosaic",4,[2,1,3,1,1,3,0,2,0,2,0,2,0,1,3,3],[2,1,3,3,0,2,1,1,0,2,0,3,3,2,0,1],false,7]]'),
(1142,'[["mosaic",4,[1,2,3,1,0,3,3,1,2,3,2,2,0,1,0,0],[0,1,0,0,1,3,2,3,3,1,2,3,2,1,0,2],false,7]]'),
(1143,'[["mosaic",4,[3,2,2,1,0,3,2,1,0,1,3,1,0,0,3,2],[0,3,0,3,1,2,2,1,1,0,1,2,3,0,3,2],false,7]]')
on conflict(id) do nothing;
