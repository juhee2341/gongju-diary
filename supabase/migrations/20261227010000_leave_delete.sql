-- 로드맵 9단계: 탈퇴·삭제 — 나가기(E3)·주인 위임·주인 맡기 요청(E1)·계정 삭제(G4) — 이슈 #8
-- 기준: docs/spec.md '삭제 처리 순서', 'owner_claims', '스케줄 작업'
--
-- 앱은 Edge Function(leave_diary·remove_member·delete_diary·delete_account)을 부르고, 그 함수가 사용자 토큰으로
-- 아래 같은 이름의 SQL 함수를 부른다. DB 삭제(1~4)는 여기서 한 트랜잭션, 사진 삭제(5)는 커밋 뒤 Edge Function이 한다.
-- 사진 삭제가 실패하거나 SQL 함수를 직접 불러도 남은 파일은 purge_photos가 정리한다.
--
-- TODO(10단계 #9) 차단 관계면 알림을 만들지 않음

-- ─────────────────────────────────────────────
-- owner_claims: 주인 장기 미접속 시 주인 맡기 요청
-- ─────────────────────────────────────────────
create table public.owner_claims (
  id uuid primary key default gen_random_uuid(),
  diary_id uuid not null references public.diaries (id) on delete cascade,
  claimant_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'expired')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create unique index owner_claims_one_pending on public.owner_claims (diary_id) where status = 'pending';

alter table public.owner_claims enable row level security;
create policy owner_claims_read on public.owner_claims for select to authenticated
  using (public.is_member(diary_id));
revoke insert, update, delete on public.owner_claims from authenticated, anon;

-- ─────────────────────────────────────────────
-- 내부 함수: 한 사람의 일기장 데이터 삭제(spec '삭제 처리 순서' 1~4). 지울 사진 경로를 돌려준다
-- ─────────────────────────────────────────────
create or replace function public.purge_member(p_diary uuid, p_user uuid, p_reason text)
returns text[] language plpgsql security definer set search_path = public as $$
declare
  photos text[];
begin
  select coalesce(array_agg(p), '{}') into photos
    from public.entries e, unnest(e.photo_paths) p
   where e.diary_id = p_diary and e.author_id = p_user;

  delete from public.entries where diary_id = p_diary and author_id = p_user;                  -- 1
  delete from public.comments c using public.entries e
   where c.entry_id = e.id and e.diary_id = p_diary and c.author_id = p_user;                    -- 2
  delete from public.reactions r using public.entries e
   where r.entry_id = e.id and e.diary_id = p_diary and r.user_id = p_user;                      -- 2
  delete from public.entry_unlocks where diary_id = p_diary and user_id = p_user;                -- 3
  delete from public.diary_members where diary_id = p_diary and user_id = p_user;                -- 4
  insert into public.member_history (diary_id, user_id, reason) values (p_diary, p_user, p_reason);
  -- 요청자가 나가면 주인 맡기 요청은 만료
  update public.owner_claims set status = 'expired', decided_at = now()
   where diary_id = p_diary and claimant_id = p_user and status = 'pending';
  return photos;
end $$;

-- 내부 함수: 주인 바꾸기. 이전 주인은 멤버로 남는다. 대기 중인 맡기 요청도 함께 정리
create or replace function public.transfer_owner(p_diary uuid, p_to uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  old_owner uuid;
begin
  select owner_id into old_owner from public.diaries where id = p_diary for update;
  if p_to = old_owner or not public.is_member(p_diary, p_to) then raise exception 'transfer_target_missing'; end if;
  update public.diary_members set role = 'member' where diary_id = p_diary and user_id = old_owner;
  update public.diary_members set role = 'owner' where diary_id = p_diary and user_id = p_to;
  update public.diaries set owner_id = p_to where id = p_diary;
  update public.owner_claims
     set status = case when claimant_id = p_to then 'approved' else 'expired' end, decided_at = now()
   where diary_id = p_diary and status = 'pending';
  perform public.notify(p_to, 'owner_transferred', p_diary, old_owner, public.noti_snapshot(old_owner, p_diary));
end $$;

-- 내부 함수: 일기장 전체 삭제 + 주인을 뺀 멤버에게 diary_deleted
create or replace function public.purge_diary(p_diary uuid)
returns text[] language plpgsql security definer set search_path = public as $$
declare
  d public.diaries;
  snap jsonb;
  members uuid[];
  photos text[];
  m uuid;
begin
  select * into d from public.diaries where id = p_diary for update;
  snap := public.noti_snapshot(d.owner_id, d.id);
  select coalesce(array_agg(user_id), '{}') into members
    from public.diary_members where diary_id = d.id and user_id <> d.owner_id;
  select coalesce(array_agg(p), '{}') into photos
    from public.entries e, unnest(e.photo_paths) p where e.diary_id = d.id;

  delete from public.diaries where id = d.id; -- 일기·댓글·반응·열림 기록·요청은 cascade
  foreach m in array members loop
    perform public.notify(m, 'diary_deleted', null, d.owner_id, snap);
  end loop;
  return photos;
end $$;

-- ─────────────────────────────────────────────
-- [E3] 나가기 / 삭제, [E2] 내보내기
-- ─────────────────────────────────────────────
create or replace function public.leave_diary(p_diary uuid, p_transfer_to uuid default null)
returns text[] language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  d public.diaries;
begin
  select * into d from public.diaries where id = p_diary for update;
  if uid is null or d.id is null or not public.is_member(p_diary, uid) then raise exception 'not_member'; end if;
  if not public.is_active_user(uid) then raise exception 'suspended'; end if;
  if d.owner_id = uid then
    if p_transfer_to is null then raise exception 'owner_choice_required'; end if;
    perform public.transfer_owner(p_diary, p_transfer_to);
  end if;
  return public.purge_member(p_diary, uid, 'left');
end $$;

create or replace function public.delete_diary(p_diary uuid)
returns text[] language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.is_owner(p_diary) then raise exception 'not_member'; end if;
  if not public.is_active_user() then raise exception 'suspended'; end if;
  return public.purge_diary(p_diary);
end $$;

create or replace function public.remove_member(p_diary uuid, p_user uuid)
returns text[] language plpgsql security definer set search_path = public as $$
begin
  perform 1 from public.diaries where id = p_diary for update;
  if not public.is_owner(p_diary) then raise exception 'not_member'; end if;
  if not public.is_active_user() then raise exception 'suspended'; end if;
  if p_user = auth.uid() or not public.is_member(p_diary, p_user) then raise exception 'not_member'; end if;
  return public.purge_member(p_diary, p_user, 'removed');
end $$;

-- [E3] 나가면 사라지는 것: 내 일기·댓글 수, 저장할 내 사진
create or replace function public.leave_summary(p_diary uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or not public.is_member(p_diary, uid) then raise exception 'not_member'; end if;
  return jsonb_build_object(
    'entries', (select count(*) from public.entries where diary_id = p_diary and author_id = uid),
    'comments', (select count(*) from public.comments c join public.entries e on e.id = c.entry_id
                  where e.diary_id = p_diary and c.author_id = uid),
    'photos', (select coalesce(jsonb_agg(p order by e.entry_date, p), '[]'::jsonb)
                 from public.entries e, unnest(e.photo_paths) p
                where e.diary_id = p_diary and e.author_id = uid)
  );
end $$;

-- ─────────────────────────────────────────────
-- [G4] 계정 삭제. p_choices: 내가 주인이고 다른 멤버가 있는 일기장마다 {일기장 id: 새 주인 id 또는 null(삭제)}
-- 혼자 남은 일기장은 선택 없이 삭제, 멤버인 일기장은 나가기와 같은 삭제.
-- 정지된 계정도 자기 정보는 지울 수 있다. 하나라도 실패하면 전부 되돌린다
-- ─────────────────────────────────────────────
create or replace function public.delete_account(p_choices jsonb default '{}')
returns text[] language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  photos text[] := '{}';
  rest text[];
  d record;
begin
  if uid is null or not exists (select 1 from public.profiles where id = uid) then raise exception 'not_member'; end if;

  for d in
    select x.id, x.owner_id from public.diaries x
     where exists (select 1 from public.diary_members m where m.diary_id = x.id and m.user_id = uid)
     order by x.id for update
  loop
    if d.owner_id <> uid then
      photos := photos || public.purge_member(d.id, uid, 'left');
    elsif not exists (select 1 from public.diary_members m where m.diary_id = d.id and m.user_id <> uid) then
      photos := photos || public.purge_diary(d.id);
    elsif not coalesce(p_choices, '{}') ? d.id::text then
      raise exception 'owner_choice_required'; -- 화면을 보는 사이 멤버가 새로 들어온 경우 등
    elsif p_choices ->> d.id::text is null then
      photos := photos || public.purge_diary(d.id);
    else
      perform public.transfer_owner(d.id, (p_choices ->> d.id::text)::uuid);
      photos := photos || public.purge_member(d.id, uid, 'left');
    end if;
  end loop;

  -- 나가기와 동시에 저장되어 남은 것이 있으면 함께 지운다
  select coalesce(array_agg(p), '{}') into rest from public.entries e, unnest(e.photo_paths) p where e.author_id = uid;
  delete from public.entries where author_id = uid;
  delete from public.comments where author_id = uid;
  delete from public.reactions where user_id = uid;
  delete from public.entry_unlocks where user_id = uid;

  -- 다른 사람의 알림에 남은 내 닉네임·댓글 사본("떠난 공주"로 표시)
  update public.notifications set snapshot = snapshot - 'nickname' - 'excerpt' where actor_id = uid;
  update public.notifications
     set snapshot = jsonb_set(snapshot, '{actor_ids}', (snapshot -> 'actor_ids') - uid::text)
   where type = 'reaction_created' and snapshot -> 'actor_ids' ? uid::text;

  -- 프로필·설정·토큰·알림·요청·연결된 구글/애플 계정까지 cascade
  delete from auth.users where id = uid;
  return photos || rest;
end $$;

-- ─────────────────────────────────────────────
-- [E1] 주인 맡기 요청: OWNER_INACTIVE 60일, OWNER_CLAIM_WAIT 7일
-- ─────────────────────────────────────────────
create or replace function public.owner_inactive(p_diary uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.diaries d join public.profiles p on p.id = d.owner_id
                  where d.id = p_diary and d.is_shared and p.last_seen_at < now() - interval '60 days')
$$;

-- 대기 중인 요청과, 내가 요청할 수 있는지
create or replace function public.owner_claim_status(p_diary uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  c record;
begin
  if auth.uid() is null or not public.is_member(p_diary) then raise exception 'not_member'; end if;
  select x.id, x.claimant_id, p.nickname, x.created_at into c
    from public.owner_claims x join public.profiles p on p.id = x.claimant_id
   where x.diary_id = p_diary and x.status = 'pending';
  return jsonb_build_object(
    'can_claim', c.id is null and not public.is_owner(p_diary) and public.owner_inactive(p_diary),
    'claim', case when c.id is not null then jsonb_build_object(
      'id', c.id, 'claimant_id', c.claimant_id, 'nickname', c.nickname,
      'days_left', greatest(0, ceil(extract(epoch from (c.created_at + interval '7 days' - now())) / 86400))::int) end
  );
end $$;

create or replace function public.request_owner_claim(p_diary uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  d public.diaries;
begin
  select * into d from public.diaries where id = p_diary for update;
  if uid is null or d.id is null or not public.is_member(p_diary, uid) then raise exception 'not_member'; end if;
  if not public.is_active_user(uid) then raise exception 'suspended'; end if;
  if d.owner_id = uid or not public.owner_inactive(p_diary) then raise exception 'request_closed'; end if;
  insert into public.owner_claims (diary_id, claimant_id) values (p_diary, uid);
  perform public.notify(d.owner_id, 'owner_claim_requested', p_diary, uid,
    public.noti_snapshot(uid, p_diary) || jsonb_build_object('days', 7));
exception when unique_violation then
  raise exception 'request_pending';
end $$;

-- 주인의 답: true = 넘겨줄게요(즉시 위임), false = 계속 맡을게요
create or replace function public.decide_owner_claim(p_claim uuid, p_approve boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  c public.owner_claims;
begin
  select * into c from public.owner_claims where id = p_claim;
  if c.id is null then raise exception 'request_closed'; end if;
  perform 1 from public.diaries where id = c.diary_id for update;
  if not public.is_owner(c.diary_id) then raise exception 'not_member'; end if;
  if not public.is_active_user() then raise exception 'suspended'; end if;
  select * into c from public.owner_claims where id = p_claim for update;
  if c.id is null or c.status <> 'pending' then raise exception 'request_closed'; end if;
  if p_approve then
    perform public.transfer_owner(c.diary_id, c.claimant_id);
  else
    update public.owner_claims set status = 'rejected', decided_at = now() where id = c.id;
    perform public.notify(c.claimant_id, 'owner_claim_rejected', c.diary_id, auth.uid(),
      public.noti_snapshot(auth.uid(), c.diary_id));
  end if;
end $$;

-- 스케줄: 7일 동안 답이 없으면 위임(T25)
create or replace function public.process_owner_claims()
returns void language plpgsql security definer set search_path = public as $$
declare
  c record;
begin
  for c in select id, diary_id, claimant_id from public.owner_claims
            where status = 'pending' and created_at <= now() - interval '7 days' loop
    perform 1 from public.diaries where id = c.diary_id for update;
    -- 잠금을 기다리는 사이 주인이 답했거나 요청자가 나갔으면 건너뛴다
    if exists (select 1 from public.owner_claims where id = c.id and status = 'pending') then
      perform public.transfer_owner(c.diary_id, c.claimant_id);
    end if;
  end loop;
end $$;

-- ─────────────────────────────────────────────
-- 내보내기도 남은 멤버에게 member_left(E2). 내보낸 주인 본인에게는 보내지 않는다
-- ─────────────────────────────────────────────
create or replace function public.on_member_history()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  d public.diaries;
  remover uuid;
  m record;
begin
  select * into d from public.diaries where id = new.diary_id;
  if new.reason = 'removed' then
    remover := coalesce(auth.uid(), d.owner_id);
    perform public.notify(new.user_id, 'member_removed', d.id, remover, public.noti_snapshot(remover, d.id));
  end if;
  for m in select user_id from public.diary_members
            where diary_id = d.id and user_id <> new.user_id and user_id is distinct from remover loop
    perform public.notify(m.user_id, 'member_left', d.id, new.user_id, public.noti_snapshot(new.user_id, d.id));
  end loop;
  return null;
end $$;

-- ─────────────────────────────────────────────
-- 정리 작업: 고아 사진(ORPHAN_CLEANUP 24시간), 프로필 없는 익명 계정(ANON_PURGE 7일)
-- 파일은 Storage API로만 지울 수 있어 목록만 만들고 Edge Function(purge_photos)이 지운다
-- ─────────────────────────────────────────────
create or replace function public.orphan_photos(p_limit int default 500)
returns table (bucket text, path text) language sql stable security definer set search_path = public as $$
  select o.bucket_id, o.name from storage.objects o
   where o.created_at < now() - interval '24 hours'
     and case o.bucket_id
       when 'entry-photos' then not exists (
         select 1 from public.entries e
          where e.id::text = split_part(o.name, '/', 2) and replace(o.name, '_thumb.jpg', '.jpg') = any (e.photo_paths))
       when 'avatars' then not exists (select 1 from public.profiles p where p.id::text || '.jpg' = o.name)
       else false end
   order by o.created_at
   limit p_limit
$$;

create or replace function public.run_purge_photos()
returns void language plpgsql security definer set search_path = public as $$
declare
  fn_url text;
  secret text;
begin
  if to_regnamespace('net') is null or to_regclass('vault.decrypted_secrets') is null then return; end if;
  if not exists (select 1 from public.orphan_photos(1)) then return; end if;
  execute $q$select
      (select decrypted_secret from vault.decrypted_secrets where name = 'push_function_url'),
      (select decrypted_secret from vault.decrypted_secrets where name = 'push_secret')$q$
    into fn_url, secret;
  if fn_url is null or secret is null then return; end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 60000)'
    using regexp_replace(fn_url, '/send_push/?$', '/purge_photos'), '{}'::jsonb,
          jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', secret);
end $$;

create or replace function public.purge_anonymous()
returns void language sql security definer set search_path = public as $$
  delete from auth.users u
   where u.is_anonymous and u.created_at < now() - interval '7 days'
     and not exists (select 1 from public.profiles p where p.id = u.id)
$$;

-- ─────────────────────────────────────────────
-- 실행 권한·스케줄
-- ─────────────────────────────────────────────
do $$
declare f text;
begin
  foreach f in array array[
    'leave_diary(uuid, uuid)', 'delete_diary(uuid)', 'remove_member(uuid, uuid)', 'leave_summary(uuid)',
    'delete_account(jsonb)', 'owner_claim_status(uuid)', 'request_owner_claim(uuid)', 'decide_owner_claim(uuid, boolean)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array[
    'purge_member(uuid, uuid, text)', 'transfer_owner(uuid, uuid)', 'purge_diary(uuid)', 'owner_inactive(uuid)',
    'process_owner_claims()', 'orphan_photos(int)', 'run_purge_photos()', 'purge_anonymous()'
  ] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;

  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('owner_claims', '10 3 * * *', 'select public.process_owner_claims()');
    perform cron.schedule('purge_photos', '20 3 * * *', 'select public.run_purge_photos()');
    perform cron.schedule('purge_anonymous', '30 3 * * *', 'select public.purge_anonymous()');
  end if;
end $$;
