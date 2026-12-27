-- Separate from learning data, payments and one-off AI trials.
create table if not exists public.reader_wallpapers(
  who text primary key,
  chosen text,
  trial_start timestamptz,
  trial_scene text
);
-- Replace only the two scene allowlists, preserving selections and trial clocks.
alter table public.reader_wallpapers
  drop constraint if exists reader_wallpapers_chosen_check,
  drop constraint if exists reader_wallpapers_trial_scene_check,
  add constraint reader_wallpapers_chosen_check check(chosen in ('summer','mist','coast','snow','station')),
  add constraint reader_wallpapers_trial_scene_check check(trial_scene in ('summer','mist','coast','snow','station'));
alter table public.reader_wallpapers enable row level security;
revoke all on public.reader_wallpapers from public,anon,authenticated;

create or replace function public.reader_wallpaper(p_uid text,p_input jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $wall$
declare
  u text:=auth.uid()::text;
  action text:=p_input->>'action';
  scene text:=p_input->>'scene';
  ts timestamptz;
  today date;
  row_data public.reader_wallpapers;
  paid boolean;
  remaining integer;
  until_time timestamptz;
begin
  if u is null or u='' or u is distinct from p_uid then raise insufficient_privilege; end if;
  if action is null or action not in ('wall.status','wall.select','wall.clear') then raise exception 'invalid action'; end if;
  if action='wall.select' and (scene is null or scene not in ('summer','mist','coast','snow','station')) then raise exception 'invalid scene'; end if;
  if action<>'wall.status' then
    perform pg_advisory_xact_lock(hashtextextended('reader_wallpaper:'||u,0));
  end if;
  ts:=clock_timestamp();
  today:=(ts at time zone 'Asia/Shanghai')::date;
  paid:=coalesce((public.support_access(u)->>'member')::boolean,false);
  select * into row_data from public.reader_wallpapers where who=u;
  if action='wall.clear' then
    update public.reader_wallpapers set chosen=null,trial_scene=null where who=u;
    row_data.chosen:=null;
    row_data.trial_scene:=null;
  elsif action='wall.select' then
    if paid then
      insert into public.reader_wallpapers(who,chosen) values(u,scene)
        on conflict(who) do update set chosen=excluded.chosen,trial_scene=null returning * into row_data;
    elsif row_data.trial_start is null or (row_data.trial_start at time zone 'Asia/Shanghai')::date<today then
      insert into public.reader_wallpapers(who,trial_start,trial_scene) values(u,ts,scene)
        on conflict(who) do update set trial_scene=excluded.trial_scene,trial_start=excluded.trial_start returning * into row_data;
    elsif ts<row_data.trial_start+interval '60 seconds' then
      update public.reader_wallpapers set trial_scene=scene where who=u returning * into row_data;
    end if;
  end if;
  until_time:=row_data.trial_start+interval '60 seconds';
  remaining:=case when until_time is null then 0 else greatest(0,floor(extract(epoch from (until_time-ts))*1000)::integer) end;
  return jsonb_build_object('paid',paid,'scene',case when paid then row_data.chosen when remaining>0 then row_data.trial_scene end,
    'remainingMs',case when paid then 0 else remaining end,
    'used',coalesce((row_data.trial_start at time zone 'Asia/Shanghai')::date=today,false),
    'resetMs',floor(extract(epoch from (((today+1)::timestamp at time zone 'Asia/Shanghai')-ts))*1000)::integer);
end $wall$;
revoke all on function public.reader_wallpaper(text,jsonb) from public,anon;
grant execute on function public.reader_wallpaper(text,jsonb) to authenticated;
notify pgrst, 'reload schema';
