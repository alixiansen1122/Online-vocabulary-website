begin;
create table if not exists public.support_entries(
 id uuid primary key default gen_random_uuid(), who text not null, cents int not null check(cents between 1 and 10000000),
 channel text not null check(channel in ('支付宝','微信')), suffix text not null check(suffix ~ '^[0-9]{6}$'),
 posted timestamptz not null default now(), paid date not null, result text not null default 'pending' check(result in ('pending','approved','rejected','void')),
 alias text not null default '' check(length(alias)<=24), message text not null default '' check(length(message)<=100),
 visible boolean not null default false, reviewed_by text, reviewed_at timestamptz
);
alter table public.support_entries drop constraint if exists support_entries_channel_check;
alter table public.support_entries add constraint support_entries_channel_check check(channel in ('支付宝','微信','爱发电'));

-- Only the sync function knows the random import key. No platform credentials in Postgres.
create table if not exists public.af_config(singleton boolean primary key check(singleton), digest bytea not null, synced timestamptz);
create table if not exists public.af_orders(
 ref text primary key check(ref ~ '^[0-9a-f]{64}$'), paid date not null,
 suffix text not null check(suffix ~ '^[0-9]{6}$'), cents int not null check(cents between 1 and 10000000)
);
create index if not exists af_paid on public.af_orders(paid);
alter table public.af_config enable row level security;
alter table public.af_orders enable row level security;
revoke all on public.af_orders,public.af_config from public,anon,authenticated;
alter table public.af_config add column if not exists started timestamptz;
create or replace function public.reader_af_start(p_key text)
returns boolean language plpgsql security definer set search_path=pg_catalog,public as $af$
begin
 update public.af_config set started=now() where digest=sha256(convert_to(p_key,'UTF8'))
 and (started is null or started<now()-interval '60 seconds');
 return found;
end $af$;
revoke all on function public.reader_af_start(text) from public,authenticated;
grant execute on function public.reader_af_start(text) to anon;
create or replace function public.reader_af_import(p_key text,p_orders jsonb)
returns integer language plpgsql security definer set search_path=pg_catalog,public as $af$
declare n int;
begin
 if not exists(select 1 from public.af_config where digest=sha256(convert_to(p_key,'UTF8'))) then raise insufficient_privilege; end if;
 if jsonb_typeof(p_orders) is distinct from 'array' or jsonb_array_length(p_orders)>1000 then raise exception 'invalid batch'; end if;
 insert into public.af_orders(ref,paid,suffix,cents)
 select ref,paid,suffix,cents from jsonb_to_recordset(p_orders) as t(ref text,paid date,suffix text,cents int)
 on conflict(ref) do nothing;
 get diagnostics n=row_count;
 update public.af_config set synced=now();
 return n;
end $af$;
revoke all on function public.reader_af_import(text,jsonb) from public,authenticated;
grant execute on function public.reader_af_import(text,jsonb) to anon;

create unique index if not exists support_verified_ref on public.support_entries(channel,paid,suffix,cents) where result='approved';
create index if not exists support_by_member on public.support_entries(who,posted);
create table if not exists public.support_members(who text primary key, enabled boolean not null, changed_by text not null, changed_at timestamptz default now());
create table if not exists public.support_goal(singleton boolean primary key default true check(singleton), cents int not null check(cents between 100 and 100000000));
insert into public.support_goal(cents) values(10000) on conflict do nothing;
alter table public.support_entries enable row level security;
alter table public.support_members enable row level security;
alter table public.support_goal enable row level security;
revoke all on public.support_entries,public.support_members,public.support_goal from public,anon,authenticated;

create or replace function public.reader_support(p_uid text,p_input jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $fn$
declare
 u text:=auth.uid()::text; op text:=p_input->>'action'; adm boolean;
 d date:=(now() at time zone 'Asia/Shanghai')::date;
 first_day date:=date_trunc('month',d::timestamp)::date;
 target text; ref uuid:=(p_input->>'id')::uuid;
begin
 if u is null or u='' or u is distinct from p_uid then raise insufficient_privilege; end if;
 adm:=exists(select 1 from public.studio_operators where user_id=u);
 if op='support.info' then
   -- Claims identify a site account. Only imported platform payments count as revenue.
   return jsonb_build_object('afSynced',(select synced from public.af_config),'month',to_char(d,'YYYY-MM'),'today',d,'admin',adm,
    'member',exists(select 1 from public.support_members where who=u and enabled),
    'goal',(select cents from public.support_goal),
    'total',(select coalesce(sum(cents),0) from (
       select cents from public.support_entries where result='approved' and channel<>'爱发电' and paid between first_day and d
       union all select cents from public.af_orders where paid between first_day and d) t),
    'count',(select count(*) from public.support_entries where result='approved' and channel<>'爱发电' and paid between first_day and d)
       +(select count(*) from public.af_orders where paid between first_day and d),
    'wall',coalesce((select jsonb_agg(x) from (select id,alias,message from public.support_entries where result='approved' and visible order by reviewed_at desc limit 60) x),'[]'::jsonb),
    'mine',coalesce((select jsonb_agg(x) from (select id,paid,cents,result,visible from public.support_entries where who=u order by posted desc limit 100) x),'[]'::jsonb));
 elsif op='support.submit' then
   perform pg_advisory_xact_lock(hashtextextended('support:'||u,0));
   if (select count(*) from public.support_entries where who=u and posted>now()-interval '24 hours')>=5 then return '{"error":"每天最多提交 5 次"}'; end if;
   if (p_input->>'paid')::date not between d-90 and d then raise exception 'invalid date'; end if;
   if exists(select 1 from public.support_entries where who=u and channel=p_input->>'channel' and suffix=p_input->>'suffix' and paid=(p_input->>'paid')::date and result in ('pending','approved')) then return '{"error":"此笔已提交，请勿重复登记"}'; end if;
   insert into public.support_entries(who,cents,channel,suffix,paid,alias,message,visible)
     values(u,(p_input->>'cents')::int,p_input->>'channel',p_input->>'suffix',(p_input->>'paid')::date,
      case when p_input->'visible'='true'::jsonb then trim(coalesce(p_input->>'alias','')) else '' end,
      case when p_input->'visible'='true'::jsonb then trim(coalesce(p_input->>'message','')) else '' end,
      coalesce(p_input->'visible'='true'::jsonb,false));
 elsif op='support.hide' then
   update public.support_entries set visible=false,alias='',message='' where who=u and id=ref;
   if not found then raise insufficient_privilege; end if;
 elsif not adm then raise insufficient_privilege;
 elsif op='support.list' then
   return jsonb_build_object('rows',coalesce((select jsonb_agg(x) from (
     select e.*,coalesce(m.enabled,false) as member from public.support_entries e left join public.support_members m using(who)
     order by (result='pending') desc,posted desc,id limit 51 offset greatest(0,(p_input->>'offset')::int)
   ) x),'[]'::jsonb));
 elsif op='support.goal' then
   update public.support_goal set cents=(p_input->>'cents')::int;
 elsif op='support.review' then
   if p_input->>'result'='approved' and exists(
     select 1 from public.support_entries e where e.id=ref and e.channel='爱发电'
     and not exists(select 1 from public.af_orders a where a.paid=e.paid and a.suffix=e.suffix and a.cents=e.cents)
   ) then return '{"error":"尚未匹配爱发电订单，请等待同步并核对日期、金额及尾号"}'; end if;
   update public.support_entries set result=p_input->>'result',reviewed_by=u,reviewed_at=now()
    where id=ref and ((result='pending' and p_input->>'result' in ('approved','rejected')) or (result='approved' and p_input->>'result'='void'));
   if not found then return '{"error":"记录已变化，请刷新"}'; end if;
 elsif op='support.member' then
   select who into strict target from public.support_entries where id=ref for update;
   if jsonb_typeof(p_input->'enabled') is distinct from 'boolean' or ((p_input->>'enabled')::boolean and not exists(select 1 from public.support_entries where id=ref and result='approved')) then raise insufficient_privilege; end if;
   insert into public.support_members(who,enabled,changed_by) values(target,(p_input->>'enabled')::boolean,u)
    on conflict(who) do update set enabled=excluded.enabled,changed_by=u,changed_at=now();
 else raise exception 'unknown action';
 end if;
 return '{"saved":true}'::jsonb;
exception when unique_violation then return '{"error":"流水信息与已核实记录重复，请检查"}'::jsonb;
end $fn$;
revoke all on function public.reader_support(text,jsonb) from public,anon;
grant execute on function public.reader_support(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
