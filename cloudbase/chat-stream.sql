begin;
-- Snapshots are encrypted under a fresh key per request. Do not store the
-- key, prompt or plaintext here. Expiry also applies if a function times out.
create table if not exists public.reader_chat_chunks (
  owner_id text not null, request_id uuid not null, ticket uuid not null,
  payload text not null check(length(payload)<=44000),
  stopped boolean not null default false, expires timestamptz not null,
  primary key(owner_id,request_id)
);
create index if not exists reader_chat_expiry on public.reader_chat_chunks(expires);
alter table public.reader_chat_chunks enable row level security;
revoke all on public.reader_chat_chunks from public,anon,authenticated;

create or replace function public.reader_chat_publish(p_key text,p_uid text,p jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $fn$
declare rid uuid:=(p->>'id')::uuid; t uuid:=(p->>'ticket')::uuid; cancelled boolean;
begin
  if not exists(select 1 from public.coach_policy where secret_hash=sha256(convert_to(p_key,'UTF8')))
    or not exists(select 1 from public.coach_meter where who=p_uid and ticket=t and outcome='pending'
                  and started>now()-interval '2 minutes') then raise insufficient_privilege;end if;
  delete from public.reader_chat_chunks where expires<=now();
  if p->>'op'='clear' then
    delete from public.reader_chat_chunks where owner_id=p_uid and request_id=rid and ticket=t;
    return '{"ok":true}';
  end if;
  if (p->>'op') is distinct from 'publish' then raise insufficient_privilege;end if;
  insert into public.reader_chat_chunks as c(owner_id,request_id,ticket,payload,expires)
  values(p_uid,rid,t,p->>'body',now()+interval '60 seconds')
  on conflict(owner_id,request_id) do update set payload=excluded.payload
    where c.ticket=excluded.ticket returning stopped into cancelled;
  return jsonb_build_object('ok',found,'cancelled',cancelled);
end $fn$;
revoke all on function public.reader_chat_publish(text,text,jsonb) from public,authenticated;
grant execute on function public.reader_chat_publish(text,text,jsonb) to anon;

create or replace function public.reader_chat_receive(p_id uuid,p_stop boolean)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $fn$
declare u text:=auth.uid()::text; chunk text;
begin
  if u is null or u='' then raise insufficient_privilege;end if;
  if p_stop then
    update public.reader_chat_chunks set stopped=true where owner_id=u and request_id=p_id and expires>now();
    return jsonb_build_object('cancelled',found);
  end if;
  select payload into chunk from public.reader_chat_chunks
    where owner_id=u and request_id=p_id and expires>now() and not stopped;
  return jsonb_build_object('chunk',chunk);
end $fn$;
revoke all on function public.reader_chat_receive(uuid,boolean) from public,anon;
grant execute on function public.reader_chat_receive(uuid,boolean) to authenticated;
notify pgrst,'reload schema';
commit;
