-- Run once in a new CloudBase PostgreSQL environment. Safe to re-run.
begin;
create table if not exists public.reader_heads (
  owner_id text primary key, version bigint not null check (version > 0),
  manifest jsonb not null, updated_at timestamptz not null default now()
);
create table if not exists public.reader_parts (
  owner_id text not null, object_id uuid not null, part integer not null check(part >= 0),
  body text not null, base_version bigint not null,
  primary key(owner_id, object_id, part)
);
create table if not exists public.reader_events (
  owner_id text not null, event_id text not null, seq bigint generated always as identity,
  payload jsonb not null, primary key(owner_id, event_id)
);
create unique index if not exists reader_event_order on public.reader_events(owner_id, seq);
do $setup$
declare t text;
begin
  foreach t in array array['reader_heads','reader_parts','reader_events'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('drop policy if exists reader_owner on public.%I', t);
    execute format('create policy reader_owner on public.%I for all to authenticated
      using (owner_id = auth.uid()::text) with check (owner_id = auth.uid()::text)', t);
  end loop;
end $setup$;
grant select, insert, update on public.reader_heads to authenticated;
grant select, insert, delete on public.reader_parts to authenticated;
grant select, insert on public.reader_events to authenticated;

-- An expected UID is a guard against an account change in another tab.
-- Only auth.uid() determines ownership. RLS also applies to direct table access.
create or replace function public.reader_sync(p_uid text, p_action text, p_input jsonb)
returns jsonb language plpgsql security invoker set search_path = pg_catalog, public as $fn$
declare
  uid text := auth.uid()::text;
  v bigint;
  m jsonb;
  item jsonb;
  parts integer;
  last_seq bigint;
  payloads jsonb;
begin
  if uid is null or uid = '' or p_uid is distinct from uid then
    raise exception 'account changed' using errcode = '42501';
  end if;
  if p_action = 'history' then
    select jsonb_agg(payload order by seq), max(seq) into payloads, last_seq from (
      select e.seq, e.payload from public.reader_events e where e.owner_id=uid
        and e.seq > (p_input->>'after')::bigint order by e.seq limit 250
    ) page;
    return jsonb_build_object('events',coalesce(payloads,'[]'::jsonb),
      'cursor',coalesce(last_seq,(p_input->>'after')::bigint), 'more',coalesce(jsonb_array_length(payloads),0)=250);
  elsif p_action = 'part' then
    select jsonb_build_object('body',body) into item from public.reader_parts
      where owner_id=uid and object_id=(p_input->>'id')::uuid and part=(p_input->>'part')::integer;
    return item;
  end if;
  -- Serialize writers for this account only, including first insert and event sequence assignment.
  if p_action <> 'read' then perform pg_advisory_xact_lock(hashtextextended(uid, 0)); end if;
  if p_action = 'events' then
    if jsonb_array_length(p_input->'events') not between 1 and 100 then raise exception 'invalid event count'; end if;
    insert into public.reader_events(owner_id,event_id,payload)
      select uid, e->>'id', e from jsonb_array_elements(p_input->'events') e
      on conflict(owner_id,event_id) do nothing;
    return jsonb_build_object('saved',true,'accepted',jsonb_array_length(p_input->'events'));
  end if;
  select version, manifest into v, m from public.reader_heads where owner_id=uid;
  v := coalesce(v,0);
  if p_action = 'read' then return jsonb_build_object('version',v,'manifest',m); end if;
  if (p_input->>'version')::bigint is distinct from v then return '{"conflict":true}'::jsonb; end if;
  if p_action = 'stage' then
    insert into public.reader_parts(owner_id,object_id,part,body,base_version)
      values(uid,(p_input->>'id')::uuid,(p_input->>'part')::integer,p_input->>'body',v);
    return '{"saved":true}'::jsonb;
  elsif p_action = 'commit' then
    m := p_input->'manifest';
    if jsonb_typeof(m) is distinct from 'array' or jsonb_array_length(m)<1 then raise exception 'empty manifest'; end if;
    for item in select value from jsonb_array_elements(m) loop
      if item ? 'id' then
        parts := (item->>'parts')::integer;
        if parts is null or parts < 1 or parts <> (select count(*) from public.reader_parts
          where owner_id=uid and object_id=(item->>'id')::uuid and part<parts) then
          raise exception 'incomplete upload';
        end if;
      elsif jsonb_typeof(item->'body') is distinct from 'string' then raise exception 'invalid manifest';
      end if;
    end loop;
    insert into public.reader_heads(owner_id,version,manifest) values(uid,v+1,m)
      on conflict(owner_id) do update set version=excluded.version,manifest=excluded.manifest,updated_at=now();
    delete from public.reader_parts p where p.owner_id=uid and p.base_version<=v and
      not exists (select 1 from jsonb_array_elements(m) entry where (entry->>'id')::uuid=p.object_id);
    return jsonb_build_object('saved',true,'version',v+1);
  end if;
  raise exception 'unknown action';
end $fn$;
revoke all on function public.reader_sync(text,text,jsonb) from public, anon;
grant execute on function public.reader_sync(text,text,jsonb) to authenticated;
notify pgrst, 'reload schema';
commit;
