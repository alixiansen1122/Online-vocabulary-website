begin;
-- Only this project's server function may access this ledger.
create table if not exists public.coach_policy(
 singleton boolean primary key default true check(singleton), secret_hash bytea not null,
 opened boolean not null default false,
 basic int[] not null default '{5,1,1}', plus int[] not null default '{50,10,5}'
);
alter table public.coach_policy add column if not exists lifetime int[] not null default '{15,3,2}';
alter table public.coach_policy add column if not exists pro int[] not null default '{100,20,10}';
create table if not exists public.coach_meter(
 ticket uuid primary key default gen_random_uuid(), who text not null, day date not null,
 category integer not null, started timestamptz default now(), outcome text default 'pending',
 model text, tokens integer, ms integer
);
create index if not exists coach_usage on public.coach_meter(day,who,category);
create table if not exists public.coach_public_cache(
 ref text primary key, content jsonb not null, generated timestamptz not null default now()
);
alter table public.coach_policy enable row level security;
alter table public.coach_meter enable row level security;
alter table public.coach_public_cache enable row level security;
revoke all on public.coach_policy,public.coach_meter,public.coach_public_cache from public,anon,authenticated;
create or replace function public.reader_coach_meter(p_key text,p_uid text,p jsonb)
 returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $fn$
declare
 cfg public.coach_policy; d date:=(now() at time zone 'Asia/Shanghai')::date;
 op text:=p->>'op'; cat int:=(p->>'category')::int; t uuid; cached jsonb; is_plus boolean; access_info jsonb; trial_cat int;
 cap int[]; used int[]; admin boolean; refkey text:=nullif(p->>'cache','');
begin
 select * into cfg from public.coach_policy where secret_hash=sha256(convert_to(p_key,'UTF8'));
 if not found then raise insufficient_privilege;end if;
 if coalesce(p_uid,'')='' or not exists(select 1 from auth.users where sub=p_uid and type='external')
   then return '{"error":"DENIED"}';end if;
 admin:=exists(select 1 from public.studio_operators where user_id=p_uid);
 access_info:=public.support_access(p_uid);
 is_plus:=(access_info->>'member')::boolean;
 cap:=case access_info->>'tier' when 'pro' then cfg.pro when 'legacy' then cfg.plus when 'lifetime' then cfg.lifetime else cfg.basic end;
 select category into trial_cat from public.support_trials where who=p_uid and day=d;
 if trial_cat is not null and not (access_info->>'pro')::boolean then cap[trial_cat]:=cap[trial_cat]+1;end if;
 if op='metrics' then
   if not admin then raise insufficient_privilege;end if;
   return (select jsonb_build_object('day',d,'calls',count(*),'ok',count(*) filter(where outcome='ok'),
     'cached',count(*) filter(where outcome='cache'),'users',count(distinct who),
     'failed',count(*) filter(where outcome='error'),'tokens',coalesce(sum(tokens),0),
     'ms',coalesce(round(avg(ms) filter(where outcome='ok')),0),'opened',cfg.opened)
     from public.coach_meter where day=d);
 end if;
 if op='finish' then
   update public.coach_meter set outcome=case when p->>'ok'='true' then 'ok' else 'error' end,
     ms=(p->>'ms')::int,tokens=(p->>'tokens')::int,model=p->>'model'
     where ticket=(p->>'ticket')::uuid and who=p_uid and outcome='pending';
   if not found then raise insufficient_privilege;end if;
   if refkey is not null and p->>'ok'='true' then
     insert into public.coach_public_cache(ref,content) values(refkey,p->'content')
     on conflict(ref) do update set content=excluded.content,generated=now();
   end if;
   return '{"ok":true}';
 end if;
 perform pg_advisory_xact_lock(hashtextextended('coach:'||p_uid,0));
 select array_agg(n order by i) into used from (
   select i,count(ticket)::int as n from generate_series(1,3) i left join public.coach_meter
     on day=d and who=p_uid and category=i and (outcome='ok' or (outcome='pending' and started>now()-interval '2 minutes'))
   group by i
 ) x;
 if op='status' then return jsonb_build_object('allowed',cfg.opened or (admin and coalesce(p->>'pilot','')='true'),'caps',cap,'used',used,'admin',admin,'plus',is_plus,'tier',access_info->>'tier','trial',not exists(select 1 from public.support_trials where who=p_uid));end if;
 if op is null or op<>'reserve' or cat is null or cat not between 1 and 3 then raise insufficient_privilege;end if;
 if (select count(*) from public.coach_meter where who=p_uid and started>now()-interval '1 minute')>=20 then return '{"error":"BUSY"}';end if;
 if not cfg.opened and not (admin and coalesce(p->>'pilot','')='true') then return '{"error":"DENIED"}';end if;
 if refkey is not null then
   select content into cached from public.coach_public_cache where ref=refkey and generated>now()-interval '30 days';
   if found then
     insert into public.coach_meter(who,day,category,outcome) values(p_uid,d,cat,'cache');
     return jsonb_build_object('cached',cached);
   end if;
 end if;
 if used[cat]>=cap[cat] then return '{"error":"QUOTA"}';end if;
 insert into public.coach_meter(who,day,category) values(p_uid,d,cat) returning ticket into t;
 return jsonb_build_object('ticket',t);
end $fn$;
revoke all on function public.reader_coach_meter(text,text,jsonb) from public,authenticated;
grant execute on function public.reader_coach_meter(text,text,jsonb) to anon;
notify pgrst,'reload schema';
commit;
