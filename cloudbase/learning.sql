begin;
create table if not exists public.reader_learning_docs(
 person text not null, doc text not null, version int not null default 1,
 payload jsonb not null, changed timestamptz not null default now(),
 primary key(person,doc)
);
create table if not exists public.reader_pairs(
 invite uuid primary key default gen_random_uuid(), host text not null unique, guest text,
 created timestamptz not null default now(), target int not null check(target between 1 and 500),
 a jsonb, b jsonb
);
create unique index if not exists reader_pair_guest on public.reader_pairs(guest);
alter table public.reader_learning_docs enable row level security;
alter table public.reader_pairs enable row level security;
revoke all on public.reader_learning_docs,public.reader_pairs from public,anon,authenticated;
create or replace function public.reader_learning(p_uid text,p jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $f$
declare
 u text:=auth.uid()::text; op text:=p->>'op'; k text:=p->>'doc'; v jsonb:=p->'data';
 entry public.reader_learning_docs; pair public.reader_pairs; shared jsonb;
begin
 if u is null or u='' or u is distinct from p_uid or not exists(select from auth.users where sub=u and type='external')
 then raise insufficient_privilege; end if;
 if op='overview' then
   if not exists(select 1 from public.studio_operators where user_id=u) then raise insufficient_privilege;end if;
   return jsonb_build_object('people',(select count(distinct person) from public.reader_learning_docs where payload<>'{}'),
     'bytes',(select coalesce(sum(octet_length(payload::text)),0) from public.reader_learning_docs),
     'pairs',(select count(*) from public.reader_pairs where guest is not null));
 end if;
 if op in ('read','write') then
   if k is null or length(k)>200 or k!~'^(round|chat|teachers|shelf|skills|legacy):.+' then raise insufficient_privilege;end if;
   if op='write' then
     if jsonb_typeof(v) is distinct from 'object' or octet_length(v::text)>900000 then return '{"error":"size"}';end if;
     perform pg_advisory_xact_lock(hashtextextended('d01:'||u,0));
   end if;
   select * into entry from public.reader_learning_docs where person=u and doc=k;
   if op='write' then
     if (p->>'version')::int is distinct from coalesce(entry.version,0) then return '{"error":"conflict"}';end if;
     if (select count(*)>250 or coalesce(sum(octet_length(payload::text)),0)+octet_length(v::text)>12000000 from public.reader_learning_docs where person=u and doc<>k) then return '{"error":"size"}';end if;
     insert into public.reader_learning_docs as d(person,doc,payload) values(u,k,v)
       on conflict(person,doc) do update set payload=excluded.payload,version=d.version+1,changed=now() returning * into entry;
   end if;
   return jsonb_build_object('version',coalesce(entry.version,0),'data',entry.payload,'changed',entry.changed);
 end if;
 if op not in ('pair','invite','join','share','leave') or op is null then raise insufficient_privilege;end if;
 perform pg_advisory_xact_lock(hashtextextended('pair:'||u,0));
 select * into pair from public.reader_pairs where u in(host,guest) for update;
 if op='leave' then
   delete from public.reader_pairs where u in(host,guest);
   return '{}';
 elsif op='invite' and pair.invite is null then
   insert into public.reader_pairs(host,target) values(u,(p->>'target')::int) returning * into pair;
 elsif op='join' and pair.invite is null then
   update public.reader_pairs set guest=u where invite=(p->>'code')::uuid and guest is null
     and host<>u and created>now()-interval '7 days' returning * into pair;
   if not found then return '{"error":"invalid"}';end if;
 elsif op='share' then
   if pair.guest is null or jsonb_typeof(v->'words') is distinct from 'array' then raise insufficient_privilege;end if;
   if jsonb_array_length(v->'words')>100 or exists(select from jsonb_array_elements(v->'words') x
     where jsonb_typeof(x)<>'string' or length(x#>>'{}')>70) then raise insufficient_privilege;end if;
   shared:=jsonb_build_object('date',(now() at time zone 'Asia/Shanghai')::date,'count',greatest(0,least(99999,(v->>'count')::int)),'words',v->'words');
   update public.reader_pairs set a=case when host=u then shared else a end,
     b=case when guest=u then shared else b end where invite=pair.invite returning * into pair;
 end if;
 if pair.invite is null then return '{}';end if;
 return jsonb_build_object('code',case when pair.guest is null then pair.invite end,'joined',pair.guest is not null,
   'target',pair.target,'expires',pair.created+interval '7 days',
   'mine',case when u=pair.host then pair.a else pair.b end,'partner',case when u=pair.host then pair.b else pair.a end);
end $f$;
revoke all on function public.reader_learning(text,jsonb) from public,anon;
grant execute on function public.reader_learning(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
