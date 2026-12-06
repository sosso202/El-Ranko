create extension if not exists pgcrypto;

create table if not exists public.ranking (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 100),
  position integer not null check (position > 0),
  created_at timestamptz not null default now()
);
create unique index if not exists ranking_name_unique on public.ranking (lower(trim(name)));
alter table public.ranking add constraint ranking_position_unique unique (position) deferrable initially deferred;
create table if not exists public.ranking_rate_limits (actor text primary key, window_start timestamptz not null, hits integer not null);
alter table public.ranking enable row level security;
alter table public.ranking_rate_limits enable row level security;
drop policy if exists "Read ranking" on public.ranking;
create policy "Read ranking" on public.ranking for select to anon using (true);
grant select on public.ranking to anon;
revoke insert, update, delete on public.ranking from anon, authenticated;
revoke all on public.ranking_rate_limits from anon, authenticated;

create or replace function public.ranking_check_rate(p_actor text) returns void language plpgsql security definer set search_path = public as $$
declare v_hits integer;
begin
  insert into ranking_rate_limits(actor, window_start, hits) values(p_actor, now(), 1)
  on conflict(actor) do update set window_start = case when ranking_rate_limits.window_start < now() - interval '1 minute' then now() else ranking_rate_limits.window_start end,
    hits = case when ranking_rate_limits.window_start < now() - interval '1 minute' then 1 else ranking_rate_limits.hits + 1 end
  returning hits into v_hits;
  if v_hits > 20 then raise exception 'rate limit exceeded'; end if;
end $$;

create or replace function public.ranking_add(p_actor text, p_name text) returns void language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(742181);
  perform ranking_check_rate(p_actor);
  p_name := regexp_replace(trim(p_name), '\s+', ' ', 'g');
  if length(p_name) not between 1 and 100 then raise exception 'Invalid name'; end if;
  insert into ranking(name, position) values(p_name, (select coalesce(max(position),0)+1 from ranking));
exception when unique_violation then raise exception 'That name already exists';
end $$;

create or replace function public.ranking_remove(p_actor text, p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare v_position integer;
begin
  perform pg_advisory_xact_lock(742181);
  perform ranking_check_rate(p_actor);
  select position into v_position from ranking where id = p_id;
  if v_position is null then raise exception 'Name not found'; end if;
  delete from ranking where id = p_id;
  update ranking set position = position - 1 where position > v_position;
end $$;

create or replace function public.ranking_move(p_actor text, p_id uuid, p_position integer) returns void language plpgsql security definer set search_path = public as $$
declare v_old integer; v_count integer;
begin
  perform pg_advisory_xact_lock(742181);
  perform ranking_check_rate(p_actor);
  select position into v_old from ranking where id = p_id;
  select count(*) into v_count from ranking;
  if v_old is null or p_position not between 1 and v_count then raise exception 'Invalid position'; end if;
  if p_position = v_old then return; end if;
  if p_position < v_old then
    update ranking set position = position + 1 where position >= p_position and position < v_old;
  else
    update ranking set position = position - 1 where position <= p_position and position > v_old;
  end if;
  update ranking set position = p_position where id = p_id;
end $$;

revoke all on function public.ranking_check_rate(text) from public, anon, authenticated;
revoke all on function public.ranking_add(text,text) from public, anon, authenticated;
revoke all on function public.ranking_remove(text,uuid) from public, anon, authenticated;
revoke all on function public.ranking_move(text,uuid,integer) from public, anon, authenticated;
grant execute on function public.ranking_add(text,text), public.ranking_remove(text,uuid), public.ranking_move(text,uuid,integer) to service_role;
alter publication supabase_realtime add table public.ranking;
