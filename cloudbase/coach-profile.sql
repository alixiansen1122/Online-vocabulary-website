-- Optional migration. Apply independently of reader.sql.
begin;
create table if not exists public.reader_coach_profiles (
  owner_id text primary key,
  goal text not null check (length(goal)<=60),
  interest text not null check (length(interest)<=60),
  minutes integer not null check (minutes between 1 and 60),
  enabled boolean not null
);
alter table public.reader_coach_profiles enable row level security;
revoke all on public.reader_coach_profiles from public, anon;
drop policy if exists coach_owner on public.reader_coach_profiles;
create policy coach_owner on public.reader_coach_profiles for all to authenticated
  using (owner_id = auth.uid()::text) with check (owner_id = auth.uid()::text);
grant select, insert, update, delete on public.reader_coach_profiles to authenticated;

create or replace function public.reader_coach_profile(p_uid text,p_action text,p_input jsonb)
returns jsonb language plpgsql security invoker set search_path = pg_catalog, public as $fn$
declare
  uid text := auth.uid()::text;
begin
  if uid is null or uid='' or p_uid is distinct from uid then
    raise exception 'account changed' using errcode='42501';
  end if;
  if p_action='save' then
    insert into public.reader_coach_profiles(owner_id,goal,interest,minutes,enabled)
    values(uid,p_input->>'goal',p_input->>'interest',(p_input->>'minutes')::integer,(p_input->>'enabled')::boolean)
    on conflict(owner_id) do update set goal=excluded.goal, interest=excluded.interest,
      minutes=excluded.minutes, enabled=excluded.enabled;
  elsif p_action='delete' then
    delete from public.reader_coach_profiles where owner_id=uid;
  elsif p_action is distinct from 'load' then
    raise exception 'unknown profile action';
  end if;
  return (select to_jsonb(p)-'owner_id' from public.reader_coach_profiles p where owner_id=uid);
end $fn$;
revoke all on function public.reader_coach_profile(text,text,jsonb) from public, anon;
grant execute on function public.reader_coach_profile(text,text,jsonb) to authenticated;
commit;
