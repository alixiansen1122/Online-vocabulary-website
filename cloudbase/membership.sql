begin;
-- Apply after support.sql. Snapshot only the legacy members on the first migration.
do $migration$
begin
 if not exists(select 1 from information_schema.columns where table_schema='public' and table_name='support_members' and column_name='legacy') then
   alter table public.support_members add column legacy boolean not null default false;
   update public.support_members set legacy=true where enabled;
 end if;
end $migration$;
alter table public.support_entries add column if not exists sku text;
create table if not exists public.support_orders(
 id uuid primary key default gen_random_uuid(), who text not null,
 sku text not null check(sku in ('lifetime','monthly','annual')),
 channel text not null, created timestamptz not null default now(),
 code text unique, payment text unique, granted timestamptz, cancelled timestamptz, actor text,
 entry uuid unique, check((payment is null)=(granted is null))
);
create index if not exists support_order_account on public.support_orders(who,granted);
create table if not exists public.support_trials(
 who text primary key, category integer not null check(category between 1 and 3), day date not null);
create table if not exists public.support_invites(who text primary key, last_seen date not null);
alter table public.support_orders enable row level security;
alter table public.support_trials enable row level security;
alter table public.support_invites enable row level security;
revoke all on public.support_orders,public.support_trials,public.support_invites from public,anon,authenticated;

create or replace function public.support_price(s text) returns int language sql immutable as $p$
 select case s when 'lifetime' then 1990 when 'monthly' then 690 when 'annual' then 5990 end
$p$;

-- Only trusted database functions can read the grant ledger. Replay in payment order on void.
create or replace function public.support_access(account text) returns jsonb
language plpgsql stable set search_path=pg_catalog,public as $access$
declare
 lifetime boolean:=false; old boolean:=false; expires timestamptz; pro boolean; row_item record;
begin
 select enabled,enabled and legacy into lifetime,old from public.support_members where who=account;
 lifetime:=coalesce(lifetime,false); old:=coalesce(old,false);
 for row_item in select granted,sku from public.support_orders where who=account and granted is not null and cancelled is null order by granted,id loop
   if row_item.sku='lifetime' then lifetime:=true;
   else expires:=((greatest(expires,row_item.granted) at time zone 'Asia/Shanghai')+
      make_interval(months=>case when row_item.sku='annual' then 12 else 1 end)) at time zone 'Asia/Shanghai';
   end if;
 end loop;
 pro:=coalesce(expires>now(),false);
 return jsonb_build_object('member',lifetime or pro,'lifetime',lifetime,'legacy',old,'pro',pro,'until',expires,
   'tier',case when pro then 'pro' when old then 'legacy' when lifetime then 'lifetime' else 'free' end);
end $access$;
revoke all on function public.support_access(text) from public,anon,authenticated;

-- The sync function supplies only a valid checkout code. Never store a payer's free text.
create or replace function public.reader_af_import(p_key text,p_orders jsonb)
returns integer language plpgsql security definer set search_path=pg_catalog,public as $af$
declare n int:=0; item record;
begin
 if not exists(select 1 from public.af_config where digest=sha256(convert_to(p_key,'UTF8'))) then raise insufficient_privilege; end if;
 if jsonb_typeof(p_orders) is distinct from 'array' or jsonb_array_length(p_orders)>1000 then raise exception 'invalid batch'; end if;
 for item in select * from jsonb_to_recordset(p_orders) as t(ref text,paid date,suffix text,cents int,code text) loop
   insert into public.af_orders(ref,paid,suffix,cents) values(item.ref,item.paid,item.suffix,item.cents) on conflict(ref) do nothing;
   if not found then continue;end if;
   n:=n+1;
   if item.code is not null then
     update public.support_orders set payment='af:'||item.ref,granted=clock_timestamp(),actor='afdian'
       where code=item.code and granted is null and cancelled is null and channel='爱发电'
       and created+interval '24 hours'>=now()
       and item.paid between (created at time zone 'Asia/Shanghai')::date and ((created+interval '24 hours') at time zone 'Asia/Shanghai')::date
       and item.cents=public.support_price(sku);
   end if;
 end loop;
 update public.af_config set synced=now();
 return n;
end $af$;
revoke all on function public.reader_af_import(text,jsonb) from public,authenticated;
grant execute on function public.reader_af_import(text,jsonb) to anon;
create or replace function public.reader_billing(p_uid text,p_input jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $fn$
declare
 u text:=auth.uid()::text; op text:=p_input->>'action'; adm boolean; d date:=(now() at time zone 'Asia/Shanghai')::date;
 chosen text:=nullif(p_input->>'sku',''); price int:=public.support_price(chosen);
 target text; response jsonb; detail jsonb; order_id uuid; receipt text; qty int;
 rec public.support_entries; pending public.support_orders;
begin
 if u is null or u='' or u is distinct from p_uid then raise insufficient_privilege; end if;
 adm:=exists(select 1 from public.studio_operators where user_id=u);
 if op='support.info' then
   response:=public.reader_support(u,p_input);
   return response||public.support_access(u)||jsonb_build_object(
     'hasSupported',exists(select 1 from public.support_entries where who=u and result='approved') or
       exists(select 1 from public.support_orders where who=u and granted is not null),
     'trial',not exists(select 1 from public.support_trials where who=u),
     'orders',coalesce((select jsonb_agg(x) from (select id,sku,channel,granted,cancelled from public.support_orders
      where who=u and granted is not null order by granted desc limit 30)x),'[]'));
 elsif op='support.checkout' then
   if price is null then raise exception 'invalid plan'; end if;
   perform pg_advisory_xact_lock(hashtextextended('checkout:'||u,0));
   if chosen='lifetime' and (public.support_access(u)->>'lifetime')::boolean then return '{"error":"你已拥有永久权益，无需重复购买"}'; end if;
   select * into pending from public.support_orders where who=u and sku=chosen and granted is null and cancelled is null
     and created>now()-interval '24 hours' order by created desc limit 1;
   if not found then
     insert into public.support_orders(who,sku,channel,code)
       values(u,chosen,'爱发电','CIYA'||upper(replace(gen_random_uuid()::text,'-',''))) returning * into pending;
   end if;
   return jsonb_build_object('id',pending.id,'code',pending.code,'cents',price,'sku',chosen,'validUntil',pending.created+interval '24 hours');
 elsif op='support.trial' then
   if public.support_access(u)->>'tier'='pro' then return '{"error":"你已开通 AI Pro"}';end if;
   insert into public.support_trials(who,day,category) values(u,d,(p_input->>'category')::int) on conflict do nothing;
   if not found then return '{"error":"本账号已经领取过体验次数"}';end if;
   return '{"saved":true}';
 elsif op='support.invite' then
   if (public.support_access(u)->>'member')::boolean or exists(select 1 from public.support_entries where who=u and result in ('pending','approved'))
     or exists(select 1 from public.support_orders where who=u and granted is not null) then return '{"show":false}';end if;
   insert into public.support_invites(who,last_seen) values(u,d) on conflict(who) do update set last_seen=d
     where public.support_invites.last_seen<date_trunc('month',d::timestamp)::date;
   return jsonb_build_object('show',found);
 elsif op='support.submit' and chosen is not null then
   if price is null or price is distinct from (p_input->>'cents')::int then return '{"error":"请核对会员档位与实付金额"}';end if;
   response:=public.reader_support(u,p_input);
   if response->>'saved'='true' then
     update public.support_entries set sku=chosen where who=u and result='pending' and paid=(p_input->>'paid')::date
       and channel=p_input->>'channel' and suffix=p_input->>'suffix' and cents=price;
   end if;
   return response;
 elsif op in ('support.submit','support.hide') then
   return public.reader_support(u,p_input);
 elsif not adm then raise insufficient_privilege;
 elsif op='support.list' then
   response:=public.reader_support(u,p_input);
   return response||jsonb_build_object('orders',coalesce((select jsonb_agg(x) from (
     select id,who,public.support_account_email(who) as email,sku,channel,granted,cancelled,
       public.support_access(who)->>'until' as expires,entry
     from public.support_orders where granted is not null
     order by granted desc limit 51 offset greatest(0,coalesce((p_input->>'offset')::int,0)))x),'[]'));
 elsif op='support.extend' then
   target:=public.support_resolve_account(p_input->>'account');
   if target is null or target='manual' or target='' or price is null then return '{"error":"请核对账号和档位"}';end if;
   if not exists(select 1 from auth.users where sub=target and type='external') then
     return '{"error":"找不到该账号"}';end if;
   order_id:=(p_input->>'request')::uuid;
   insert into public.support_orders(id,who,sku,channel,payment,granted,actor)
     values(order_id,target,chosen,'管理员','gift:'||order_id,clock_timestamp(),u);
   return public.support_access(target);
 elsif op='support.voidOrder' then
   update public.support_orders set cancelled=clock_timestamp(),actor=u where id=(p_input->>'id')::uuid
    and granted is not null and cancelled is null returning entry into order_id;
   if not found then return '{"error":"该授权已变更，请刷新列表"}';end if;
   if order_id is not null then
     update public.support_entries set result='void',reviewed_by=u,reviewed_at=now() where id=order_id;
   end if;
   return '{"saved":true}';
 elsif op in ('support.edit','support.delete','support.review') then
   select * into rec from public.support_entries where id=(p_input->>'id')::uuid for update;
   if rec.sku is not null then
     if op<>'support.review' or p_input->>'result'='void' then return '{"error":"会员登记请通过审核、驳回或授权记录撤销处理"}';end if;
     if p_input->>'result'='approved' then
       if rec.cents is distinct from public.support_price(rec.sku) then return '{"error":"实付金额不匹配"}';end if;
       if rec.channel='爱发电' then
         select count(*),min(a.ref) into qty,receipt from public.af_orders a where a.paid=rec.paid and a.suffix=rec.suffix and a.cents=rec.cents;
         if qty<>1 then return '{"error":"未唯一匹配爱发电订单，请核实后处理"}';end if;
         receipt:='af:'||receipt;
       else receipt:=concat_ws(':',rec.channel,rec.paid,rec.suffix,rec.cents); end if;
       if exists(select 1 from public.support_orders where payment=receipt) then return '{"error":"这笔付款已经处理，请勿重复授权"}';end if;
       response:=public.reader_support(u,p_input);
       if response->>'saved'='true' then
         insert into public.support_orders(who,sku,channel,payment,entry,granted,actor)
           values(rec.who,rec.sku,rec.channel,receipt,rec.id,clock_timestamp(),u);
       end if;
       return response;
     end if;
   end if;
 end if;
 return public.reader_support(u,p_input);
exception when unique_violation then return '{"error":"这笔授权已处理，请刷新"}';
end $fn$;
revoke all on function public.reader_billing(text,jsonb) from public,anon;
grant execute on function public.reader_billing(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
