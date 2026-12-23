begin;
create table if not exists public.studio_operators(user_id text primary key);
create table if not exists public.studio_publications(
 id text not null, version integer not null, title text not null, body text not null,
 kind text not null, live boolean not null, updated bigint not null, primary key(id,version)
);
create table if not exists public.studio_feedback(
 id uuid primary key default gen_random_uuid(), author text not null, body text not null, created bigint not null, resolved boolean not null default false
);
create index if not exists studio_feedback_author on public.studio_feedback(author,created);
create table if not exists public.studio_usage(metric text primary key, used numeric not null, quota numeric not null, updated bigint not null);
alter table public.studio_operators enable row level security;
alter table public.studio_publications enable row level security;
alter table public.studio_feedback enable row level security;
alter table public.studio_usage enable row level security;
revoke all on public.studio_operators,public.studio_publications,public.studio_feedback,public.studio_usage from public,anon,authenticated;

create table if not exists public.studio_snapshots(
 owner_id text not null, day date not null, version bigint not null, manifest jsonb not null,
 primary key(owner_id,day)
);
alter table public.studio_snapshots enable row level security;
revoke all on public.studio_snapshots from public,anon,authenticated;
create or replace function public.reader_studio(p_uid text,p_input jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $fn$
declare
 uid text := auth.uid()::text;
 op text := p_input->>'action';
 k text := p_input->>'id';
 content text := p_input->>'body';
 heading text := p_input->>'title';
 category text := p_input->>'kind';
 v integer := (p_input->>'version')::integer;
 stamp bigint := floor(extract(epoch from now())*1000);
 operator_ok boolean;
 result jsonb;
begin
 if uid is null or uid='' or uid is distinct from p_uid then raise insufficient_privilege; end if;
 operator_ok := exists(select 1 from public.studio_operators where user_id=uid);
 if op='archive' then
   perform pg_advisory_xact_lock(hashtextextended(uid,0));
   if not exists(select 1 from public.studio_snapshots where owner_id=uid and day=(now() at time zone 'Asia/Shanghai')::date) then
     insert into public.studio_snapshots(owner_id,day,version,manifest)
     select uid,(now() at time zone 'Asia/Shanghai')::date,h.version,(
       select jsonb_agg(case when entry ? 'body' then entry->>'body' else (
         select string_agg(p.body,'' order by p.part) from public.reader_parts p
         where p.owner_id=uid and p.object_id=(entry->>'id')::uuid and p.part<(entry->>'parts')::int
       ) end order by idx) from jsonb_array_elements(h.manifest) with ordinality as m(entry,idx)
     ) from public.reader_heads h where h.owner_id=uid on conflict do nothing;
     delete from public.studio_snapshots where owner_id=uid and day in
      (select day from public.studio_snapshots where owner_id=uid order by day desc offset 7);
   end if;
   return jsonb_build_object('saved',exists(select 1 from public.studio_snapshots where owner_id=uid));
 elsif op='versions' then
   return jsonb_build_object('versions',coalesce((select jsonb_agg(day::text||'-'||version order by day desc)
     from public.studio_snapshots where owner_id=uid),'[]'::jsonb));
 elsif op='retrieve' then
   select jsonb_build_object('manifest',manifest) into result from public.studio_snapshots
     where owner_id=uid and day::text||'-'||version=k;
   return coalesce(result,'{"error":"找不到此版本"}'::jsonb);
 elsif op='voices' then
   return jsonb_build_object('items',coalesce((select jsonb_agg(t) from (
    select id,version,title,live from public.studio_publications p where kind='voice' and (live or operator_ok)
    and version=(select max(version) from public.studio_publications where id=p.id)
   ) t),'[]'::jsonb));
 elsif op='index' then
   return jsonb_build_object('admin',operator_ok,'items',coalesce((select jsonb_agg(t) from (
    select id,version,title,kind,live,updated from public.studio_publications p where kind<>'voice' and (live or operator_ok)
    and version=(select max(version) from public.studio_publications where id=p.id) order by updated desc limit 100
   ) t),'[]'::jsonb));
 elsif op='read' then
   select to_jsonb(p) into result from public.studio_publications p where id=k and version=v
   and (operator_ok or (live and version=(select max(version) from public.studio_publications where id=k)));
   return coalesce(result,'{"error":"版本已变化，请刷新"}'::jsonb);
 elsif op='feedback' then
   if content is null or length(trim(content)) not between 1 and 1000 then raise exception 'invalid feedback'; end if;
   perform pg_advisory_xact_lock(hashtextextended('feedback:'||uid,0));
   if (select count(*) from public.studio_feedback where author=uid and created>stamp-86400000)>=10 then
     return '{"error":"每天最多提交 10 条"}'::jsonb;
   end if;
   insert into public.studio_feedback(author,body,created) values(uid,content,stamp);
   return '{"saved":true}'::jsonb;
 end if;
 if not operator_ok then raise insufficient_privilege; end if;
 if op='publish' then
   if k is null or k !~ '^[a-z0-9-]{1,64}$' or v is null or v<0 or category is null or category not in ('book','notice','log','voice')
     or heading is null or length(trim(heading)) not between 1 and 80 or content is null or length(trim(content))=0
     or octet_length(content)>480000 or jsonb_typeof(p_input->'live') is distinct from 'boolean' then raise exception 'invalid publication'; end if;
   if category='voice' and (k !~ '^voice-[a-f0-9]{40}$' or heading !~ '^(us|uk):.+' or
      ((p_input->>'live')::boolean and (length(content)>256000 or content !~ '^[a-zA-Z0-9+/]+=*$'))) then
     raise exception 'invalid recording';
   end if;
   perform pg_advisory_xact_lock(hashtextextended('publish:'||k,0));
   if v<>(select coalesce(max(version),0) from public.studio_publications where id=k)
     or exists(select 1 from public.studio_publications where id=k and kind<>category) then
     return '{"error":"版本冲突，请刷新后重试"}'::jsonb;
   end if;
   insert into public.studio_publications values(k,v+1,heading,content,category,(p_input->>'live')::boolean,stamp);
 elsif op='resolve' then
   update public.studio_feedback set resolved=(p_input->>'resolved')::boolean where id=k::uuid;
 elsif op='usage' then
   if p_input->>'metric' not in ('数据库 MB','对象存储 MB','流量 GB','请求次数','资源点') or
     jsonb_typeof(p_input->'used') is distinct from 'number' or jsonb_typeof(p_input->'quota') is distinct from 'number'
     or (p_input->>'used')::numeric<0 or (p_input->>'quota')::numeric<=0 then raise exception 'invalid usage'; end if;
   insert into public.studio_usage values(p_input->>'metric',(p_input->>'used')::numeric,(p_input->>'quota')::numeric,stamp)
   on conflict(metric) do update set used=excluded.used,quota=excluded.quota,updated=excluded.updated;
 elsif op='stats' then
   return jsonb_build_object(
    'users',(select count(*) from public.reader_heads),
    'active',(select count(*) from public.reader_heads where updated_at>=date_trunc('day',now() at time zone 'Asia/Shanghai') at time zone 'Asia/Shanghai'),
    'backups',(select count(distinct owner_id) from public.studio_snapshots),
    'images',(select count(*) from public.reader_art where scope='public'),
    'size',pg_total_relation_size('public.studio_snapshots')+pg_total_relation_size('public.reader_heads')+pg_total_relation_size('public.reader_parts')+
      pg_total_relation_size('public.reader_events')+pg_total_relation_size('public.reader_art')+
      pg_total_relation_size('public.studio_publications')+pg_total_relation_size('public.studio_feedback'),
    'accounts',coalesce((select jsonb_agg(t) from (select left(md5(owner_id),8) as code,updated_at as updated,version
      from public.reader_heads order by updated_at desc limit 100) t),'[]'::jsonb),
    'feedback',coalesce((select jsonb_agg(t) from (select id,body,created,resolved from public.studio_feedback order by resolved,created desc limit 100) t),'[]'::jsonb),
    'usage',coalesce((select jsonb_agg(t) from public.studio_usage t),'[]'::jsonb));
 else raise exception 'unknown action';
 end if;
 return '{"saved":true}'::jsonb;
end $fn$;
revoke all on function public.reader_studio(text,jsonb) from public,anon;
grant execute on function public.reader_studio(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
