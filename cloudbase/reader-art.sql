begin;
create table if not exists public.art_publishers (user_id text primary key);
create table if not exists public.reader_art (
  scope text not null, term text not null, revision uuid not null, signature text not null,
  body bytea not null, previous bytea, previous_signature text, primary key(scope,term)
);
alter table public.art_publishers enable row level security;
alter table public.reader_art enable row level security;
revoke all on public.art_publishers, public.reader_art from public, anon, authenticated;

create or replace function public.reader_art_api(p_uid text, p_input jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $fn$
declare
  uid text := auth.uid()::text;
  publisher boolean;
  shared boolean := coalesce((p_input->>'shared')::boolean,false);
  target text;
  op text := p_input->>'action';
  k text := p_input->>'term';
  sig text := p_input->>'signature';
  image bytea;
  rec public.reader_art%rowtype;
begin
  if uid is null or uid='' or uid<>p_uid or p_uid is null then raise insufficient_privilege; end if;
  publisher := exists(select 1 from public.art_publishers where user_id=uid);
  target := case when shared then 'public' else 'user:'||uid end;
  if op='index' then
    return jsonb_build_object('publisher',publisher,'rows',coalesce((
      select jsonb_agg(jsonb_build_object('shared',scope='public','term',term,'signature',signature,
        'revision',revision,'undo',previous is not null)) from public.reader_art
        where scope in ('public','user:'||uid)), '[]'::jsonb));
  end if;
  if k is null or length(trim(k)) not between 1 and 180 then raise exception 'bad term'; end if;
  if op <> 'read' then
    if shared and not publisher then raise insufficient_privilege; end if;
    perform pg_advisory_xact_lock(hashtextextended('art:'||target,0));
  end if;
  select * into rec from public.reader_art where scope=target and term=k;
  if rec.revision::text is distinct from p_input->>'revision' then return '{"error":"图册版本已变化，请刷新"}'::jsonb; end if;
  if op='read' and rec.revision is not null then
    return jsonb_build_object('data',replace(encode(rec.body,'base64'),chr(10),''));
  elsif op='save' then
    if length(p_input->>'data')>180000 or sig !~ '^[01]{64}$' then raise exception 'invalid image'; end if;
    image := decode(p_input->>'data','base64');
    if substring(image from 1 for 4) <> 'RIFF'::bytea or substring(image from 9 for 4) <> 'WEBP'::bytea then raise exception 'invalid format'; end if;
    if rec.revision is null and (select count(*) from public.reader_art where scope=target) >= (case when shared then 5000 else 120 end)
      then return '{"error":"图册已满"}'::jsonb; end if;
    insert into public.reader_art(scope,term,revision,signature,body) values(target,k,gen_random_uuid(),sig,image)
    on conflict(scope,term) do update set previous=reader_art.body,previous_signature=reader_art.signature,
      body=excluded.body,revision=excluded.revision,signature=excluded.signature;
  elsif op='reset' and rec.revision is not null then
    delete from public.reader_art where scope=target and term=k;
  elsif op='undo' and rec.previous is not null then
    update public.reader_art set revision=gen_random_uuid(),body=previous,signature=previous_signature,
      previous=body,previous_signature=signature where scope=target and term=k;
  else raise exception 'bad action'; end if;
  return '{"saved":true}'::jsonb;
end $fn$;
revoke all on function public.reader_art_api(text,jsonb) from public, anon;
grant execute on function public.reader_art_api(text,jsonb) to authenticated;
commit;
