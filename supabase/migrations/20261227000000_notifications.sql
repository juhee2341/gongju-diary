-- 로드맵 8단계: 알림 — 알림 목록(F1)·알림 설정(G3)·푸시·저녁 리마인드 — 이슈 #7
-- 기준: docs/spec.md '알림 종류', '데이터 구조 > notifications·user_settings·push_tokens', '스케줄 작업', '푸시 데이터'
--
-- 흐름
--   행동(일기·댓글·리액션·참여 요청·멤버 변화) → 트리거가 notifications 행 생성
--   → notifications 트리거가 push_job()으로 받을 기기·문구 재료를 모아 pg_net으로 Edge Function(send_push) 호출
--   → send_push가 문구를 만들어 Expo Push로 보내고, 실패한 토큰을 지운다
--   저녁 리마인드: pg_cron 30분마다 run_reminders() → reminder_jobs()를 send_push로 한 번에 보낸다(목록엔 저장 안 함)
--
-- 설정·뮤트 확인은 send_push가 아니라 push_job()에서 한다(DB 테스트로 검증할 수 있고, 보낼 것 없는 호출을 줄인다).
-- pg_net·pg_cron·vault가 없는 환경(PGlite 테스트, 시크릿 미등록 프로젝트)에서는 발송만 건너뛴다.
-- dev/prod 시크릿 등록: docs/tech-validation.md 6번 참고(vault: push_function_url, push_secret)
--
-- TODO(9단계 #8) owner_transferred·diary_deleted·owner_claim_* 알림
-- TODO(10단계 #9) 차단 관계면 알림을 만들지 않고, 차단 전 알림은 목록에서 숨김. 앱 잠금 켜짐이면 푸시 미리보기 가림

-- ─────────────────────────────────────────────
-- notifications
-- ─────────────────────────────────────────────
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null check (type in (
    'entry_created', 'comment_created', 'reaction_created',
    'join_requested', 'join_approved', 'join_rejected',
    'member_joined', 'member_left', 'member_removed',
    'owner_transferred', 'diary_deleted', 'owner_claim_requested', 'owner_claim_rejected'
  )),
  diary_id uuid references public.diaries (id) on delete set null,
  entry_id uuid references public.entries (id) on delete set null,
  comment_id uuid references public.comments (id) on delete set null,
  request_id uuid references public.join_requests (id) on delete set null,
  actor_id uuid references public.profiles (id) on delete set null,
  actor_count int not null default 1,
  -- nickname, diary_name, entry_date, excerpt, actor_ids(리액션 묶음) — 대상이 지워져도 문구 유지
  snapshot jsonb not null default '{}',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_created on public.notifications (user_id, created_at desc);
create index notifications_user_unread on public.notifications (user_id) where read_at is null;

alter table public.notifications enable row level security;
create policy notifications_read on public.notifications for select to authenticated
  using (user_id = auth.uid());
create policy notifications_mark_read on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke insert, update, delete on public.notifications from authenticated, anon;
grant update (read_at) on public.notifications to authenticated;

-- 리마인드를 하루 1번만 보내기 위한 기록(사용자 현지 날짜)
alter table public.user_settings add column reminder_sent_on date;
-- 리마인드 시각은 30분 단위(G3)
alter table public.user_settings add constraint reminder_time_half_hour
  check (extract(second from reminder_time) = 0 and extract(minute from reminder_time) in (0, 30));
-- reminder_sent_on은 서버만 바꾼다
revoke update on public.user_settings from authenticated;
grant update (push_entry, push_comment, push_reaction, push_membership, reminder_on, reminder_time)
  on public.user_settings to authenticated;

-- ─────────────────────────────────────────────
-- 알림 만들기 공통: 받는 사람 = 행동한 사람이면 만들지 않는다
-- ─────────────────────────────────────────────
create or replace function public.notify(
  p_user uuid, p_type text, p_diary uuid, p_actor uuid, p_snapshot jsonb,
  p_entry uuid default null, p_comment uuid default null, p_request uuid default null
) returns void language plpgsql security definer set search_path = public as $$
begin
  if p_user is null or p_user = p_actor then return; end if;
  if not exists (select 1 from public.profiles where id = p_user) then return; end if;
  insert into public.notifications (user_id, type, diary_id, entry_id, comment_id, request_id, actor_id, snapshot)
  values (p_user, p_type, p_diary, p_entry, p_comment, p_request, p_actor, coalesce(p_snapshot, '{}'));
end $$;

create or replace function public.noti_snapshot(p_actor uuid, p_diary uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'nickname', (select nickname from public.profiles where id = p_actor),
    'diary_name', (select name from public.diaries where id = p_diary)
  )
$$;

-- ─────────────────────────────────────────────
-- entry_created: 같은 일기장의 다른 멤버(새로 쓸 때만, 수정은 알리지 않음. 늦은 일기도 같은 알림 — T4)
-- ─────────────────────────────────────────────
create or replace function public.on_entry_created()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  snap jsonb := public.noti_snapshot(new.author_id, new.diary_id)
                || jsonb_build_object('entry_date', new.entry_date);
  m record;
begin
  for m in select user_id from public.diary_members where diary_id = new.diary_id and user_id <> new.author_id loop
    perform public.notify(m.user_id, 'entry_created', new.diary_id, new.author_id, snap, new.id);
  end loop;
  return null;
end $$;
create trigger entries_notify after insert on public.entries
  for each row execute function public.on_entry_created();

-- ─────────────────────────────────────────────
-- comment_created: 일기 작성자 + 그 일기에 댓글 단 멤버(본인 제외)
-- excerpt는 넉넉히 저장하고, 앞 20자(grapheme) 자르기는 표시하는 쪽(앱·send_push)에서 한다
-- ─────────────────────────────────────────────
create or replace function public.on_comment_created()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  e public.entries;
  snap jsonb;
  r record;
begin
  select * into e from public.entries where id = new.entry_id;
  snap := public.noti_snapshot(new.author_id, e.diary_id)
          || jsonb_build_object('entry_date', e.entry_date, 'excerpt', left(new.content, 40));
  for r in
    select e.author_id as uid
    union
    select distinct c.author_id from public.comments c where c.entry_id = new.entry_id and c.id <> new.id
  loop
    if public.is_member(e.diary_id, r.uid) then
      perform public.notify(r.uid, 'comment_created', e.diary_id, new.author_id, snap, e.id, new.id);
    end if;
  end loop;
  return null;
end $$;
create trigger comments_notify after insert on public.comments
  for each row execute function public.on_comment_created();

-- ─────────────────────────────────────────────
-- reaction_created: 일기 작성자(본인 반응 제외). 같은 일기의 안 읽은 리액션 알림이 있으면 1개로 합친다(F1)
-- 리액션 교체(update)·취소(delete)는 알리지 않고, 이미 만든 알림도 지우지 않는다
-- ─────────────────────────────────────────────
create or replace function public.on_reaction_created()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  e public.entries;
  existing public.notifications;
  actors jsonb;
begin
  select * into e from public.entries where id = new.entry_id;
  if e.author_id = new.user_id then return null; end if;

  select * into existing from public.notifications
   where user_id = e.author_id and type = 'reaction_created' and entry_id = e.id and read_at is null
   order by created_at desc limit 1
   for update;

  if existing.id is null then
    perform public.notify(e.author_id, 'reaction_created', e.diary_id, new.user_id,
      public.noti_snapshot(new.user_id, e.diary_id)
        || jsonb_build_object('entry_date', e.entry_date, 'actor_ids', jsonb_build_array(new.user_id)),
      e.id);
    return null;
  end if;

  actors := coalesce(existing.snapshot -> 'actor_ids', '[]'::jsonb);
  if not actors ? new.user_id::text then
    actors := actors || jsonb_build_array(new.user_id);
  end if;
  update public.notifications
     set actor_id = new.user_id,
         actor_count = jsonb_array_length(actors),
         snapshot = existing.snapshot || public.noti_snapshot(new.user_id, e.diary_id)
                    || jsonb_build_object('actor_ids', actors),
         created_at = now()
   where id = existing.id;
  return null;
end $$;
create trigger reactions_notify after insert on public.reactions
  for each row execute function public.on_reaction_created();

-- ─────────────────────────────────────────────
-- join_requested → 주인 / join_approved·join_rejected → 요청자 / member_joined → 기존 멤버(푸시 없음)
-- ─────────────────────────────────────────────
create or replace function public.on_join_request()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  d public.diaries;
  snap jsonb;
  m record;
begin
  select * into d from public.diaries where id = new.diary_id;
  snap := public.noti_snapshot(new.user_id, new.diary_id);

  if tg_op = 'INSERT' then
    if new.status = 'pending' then
      perform public.notify(d.owner_id, 'join_requested', d.id, new.user_id, snap, p_request => new.id);
    end if;
    return null;
  end if;

  if old.status = 'pending' and new.status = 'approved' then
    perform public.notify(new.user_id, 'join_approved', d.id, d.owner_id, snap, p_request => new.id);
    for m in select user_id from public.diary_members
              where diary_id = d.id and user_id <> new.user_id and user_id <> coalesce(auth.uid(), d.owner_id) loop
      perform public.notify(m.user_id, 'member_joined', d.id, new.user_id, snap);
    end loop;
  elsif old.status = 'pending' and new.status = 'rejected' then
    perform public.notify(new.user_id, 'join_rejected', d.id, d.owner_id, snap, p_request => new.id);
  end if;
  return null;
end $$;
create trigger join_requests_notify after insert or update of status on public.join_requests
  for each row execute function public.on_join_request();

-- ─────────────────────────────────────────────
-- member_removed → 내보내진 사람 / member_left → 남은 멤버(푸시 없음, 9단계 나가기에서 기록)
-- ─────────────────────────────────────────────
create or replace function public.on_member_history()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  d public.diaries;
  m record;
begin
  select * into d from public.diaries where id = new.diary_id;
  if new.reason = 'removed' then
    perform public.notify(new.user_id, 'member_removed', d.id, coalesce(auth.uid(), d.owner_id),
      public.noti_snapshot(coalesce(auth.uid(), d.owner_id), d.id));
  else
    for m in select user_id from public.diary_members where diary_id = d.id and user_id <> new.user_id loop
      perform public.notify(m.user_id, 'member_left', d.id, new.user_id, public.noti_snapshot(new.user_id, d.id));
    end loop;
  end if;
  return null;
end $$;
create trigger member_history_notify after insert on public.member_history
  for each row execute function public.on_member_history();

-- ─────────────────────────────────────────────
-- 푸시 발송 판단: 알림 종류별 스위치(G3), 일기장 알림 끄기(E1, 푸시만 막음), 기기 토큰
-- 돌려주는 값은 send_push의 job 하나. 보내지 않으면 null
-- ─────────────────────────────────────────────
create or replace function public.push_switch(p_type text)
returns text language sql immutable as $$
  select case p_type
    when 'entry_created' then 'push_entry'
    when 'comment_created' then 'push_comment'
    when 'reaction_created' then 'push_reaction'
    when 'join_requested' then 'push_membership'
    when 'join_approved' then 'push_membership'
    when 'join_rejected' then 'push_membership'
    when 'member_removed' then 'push_membership'
    when 'owner_transferred' then 'push_membership'
    when 'diary_deleted' then 'push_membership'
    when 'owner_claim_rejected' then 'push_membership'
    when 'owner_claim_requested' then 'always'
    else null -- member_joined, member_left: 푸시 없음
  end
$$;

create or replace function public.unread_count(p_user uuid)
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.notifications where user_id = p_user and read_at is null
$$;

create or replace function public.push_job(p_notification uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  n public.notifications;
  s public.user_settings;
  sw text;
  tokens text[];
  on_ boolean;
begin
  select * into n from public.notifications where id = p_notification;
  if n.id is null then return null; end if;
  sw := public.push_switch(n.type);
  if sw is null then return null; end if;

  select * into s from public.user_settings where user_id = n.user_id;
  on_ := case sw
    when 'always' then true
    when 'push_entry' then coalesce(s.push_entry, true)
    when 'push_comment' then coalesce(s.push_comment, true)
    when 'push_reaction' then coalesce(s.push_reaction, true)
    when 'push_membership' then coalesce(s.push_membership, true)
  end;
  if not on_ then return null; end if;

  -- 일기장별 알림 끄기: 그 일기장의 멤버일 때만 적용(내보내짐·삭제 알림은 이미 멤버가 아님)
  if sw <> 'always' and exists (
    select 1 from public.diary_members m where m.diary_id = n.diary_id and m.user_id = n.user_id and m.muted
  ) then return null; end if;

  select array_agg(token order by updated_at desc) into tokens from public.push_tokens where user_id = n.user_id;
  if tokens is null then return null; end if;

  return jsonb_build_object(
    'tokens', to_jsonb(tokens),
    'type', n.type,
    'snapshot', n.snapshot,
    'actor_count', n.actor_count,
    'badge', public.unread_count(n.user_id),
    'data', jsonb_strip_nulls(jsonb_build_object(
      'type', n.type,
      'diary_id', n.diary_id,
      'entry_id', n.entry_id,
      'entry_date', n.snapshot ->> 'entry_date',
      'notification_id', n.id
    ))
  );
end $$;

-- pg_net으로 send_push 호출. 시크릿·확장이 없으면 조용히 건너뛴다
create or replace function public.post_push(p_jobs jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  fn_url text;
  secret text;
begin
  if p_jobs is null or jsonb_array_length(p_jobs) = 0 then return; end if;
  if to_regnamespace('net') is null or to_regclass('vault.decrypted_secrets') is null then return; end if;
  execute $q$select
      (select decrypted_secret from vault.decrypted_secrets where name = 'push_function_url'),
      (select decrypted_secret from vault.decrypted_secrets where name = 'push_secret')$q$
    into fn_url, secret;
  if fn_url is null or secret is null then return; end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 10000)'
    using fn_url, jsonb_build_object('jobs', p_jobs),
          jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', secret);
exception when others then
  -- 푸시는 부가 기능: 발송 요청이 실패해도 일기·댓글 저장은 되돌리지 않는다
  raise warning 'post_push failed: %', sqlerrm;
end $$;

create or replace function public.on_notification_push()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  job jsonb;
begin
  if tg_op = 'UPDATE' and new.actor_count = old.actor_count then return null; end if;
  job := public.push_job(new.id);
  if job is not null then perform public.post_push(jsonb_build_array(job)); end if;
  return null;
end $$;
create trigger notifications_push after insert or update of actor_count on public.notifications
  for each row execute function public.on_notification_push();

-- ─────────────────────────────────────────────
-- 저녁 리마인드(G3, T24): reminder_time이 된 사용자(30분 창) 중 오늘 안 쓴 함께 쓰기 일기장(뮤트 제외)이
-- 1개 이상이면 하루 1회. N = 그 일기장들에 오늘 일기를 쓴 다른 멤버 수
-- ─────────────────────────────────────────────
create or replace function public.reminder_jobs(p_now timestamptz default now())
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  jobs jsonb := '[]';
  r record;
begin
  for r in
    with due as (
      select s.user_id, (p_now at time zone s.timezone)::date as today
        from public.user_settings s
       where s.reminder_on
         and s.reminder_sent_on is distinct from (p_now at time zone s.timezone)::date
         -- 현지 시각이 reminder_time 이후 30분 안(자정을 넘는 경우 포함)
         and ((extract(epoch from (p_now at time zone s.timezone)::time) - extract(epoch from s.reminder_time))::int
              + 86400) % 86400 < 30 * 60
         and exists (select 1 from public.push_tokens t where t.user_id = s.user_id)
         and exists (select 1 from public.profiles p where p.id = s.user_id and p.status = 'active')
    ),
    open_diaries as (
      select due.user_id, due.today, m.diary_id
        from due
        join public.diary_members m on m.user_id = due.user_id and not m.muted
        join public.diaries d on d.id = m.diary_id and d.is_shared
       where not exists (select 1 from public.entries e
                          where e.diary_id = m.diary_id and e.author_id = due.user_id and e.entry_date = due.today)
    )
    select o.user_id, o.today,
           (select count(distinct e.author_id)::int
              from public.entries e
             where e.diary_id in (select o2.diary_id from open_diaries o2 where o2.user_id = o.user_id)
               and e.entry_date = o.today and e.author_id <> o.user_id) as written,
           (select array_agg(token) from public.push_tokens t where t.user_id = o.user_id) as tokens
      from open_diaries o
     group by o.user_id, o.today
  loop
    update public.user_settings set reminder_sent_on = r.today where user_id = r.user_id;
    jobs := jobs || jsonb_build_array(jsonb_build_object(
      'tokens', to_jsonb(r.tokens),
      'type', 'reminder',
      'snapshot', jsonb_build_object('count', r.written),
      'actor_count', 0,
      'badge', public.unread_count(r.user_id),
      'data', jsonb_build_object('type', 'reminder')
    ));
  end loop;
  return jobs;
end $$;

create or replace function public.run_reminders()
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.post_push(public.reminder_jobs());
end $$;

-- 30일 지난 알림 삭제(NOTI_RETENTION), 30일 지난 대기 요청 만료(REQUEST_EXPIRE)
create or replace function public.purge_daily()
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from public.notifications where created_at < now() - interval '30 days';
  perform public.expire_stale_requests();
end $$;

-- ─────────────────────────────────────────────
-- 앱 RPC
-- ─────────────────────────────────────────────
-- [F1] 목록: 30개씩(NOTI_PAGE). 대상이 사라졌는지(gone)와 join_requested의 요청 상태를 함께 돌려준다
create or replace function public.my_notifications(p_before timestamptz default null, p_limit int default 30)
returns table (
  id uuid, type text, diary_id uuid, entry_id uuid, comment_id uuid, request_id uuid,
  actor_id uuid, actor_count int, snapshot jsonb, read_at timestamptz, created_at timestamptz,
  actor_avatar_type text, actor_avatar_emoji text, actor_avatar_path text,
  diary_cover text, gone boolean, request_status text
)
language sql stable security definer set search_path = public as $$
  select n.id, n.type, n.diary_id, n.entry_id, n.comment_id, n.request_id,
         n.actor_id, n.actor_count, n.snapshot, n.read_at, n.created_at,
         p.avatar_type, p.avatar_emoji, p.avatar_path,
         d.cover_color,
         case
           -- 일기장을 떠난 뒤 받는 알림(B1·B4로 이동)은 사라진 대상이 없다
           when n.type in ('member_removed', 'diary_deleted', 'join_rejected') then false
           when n.diary_id is null or not public.is_member(n.diary_id, n.user_id) then true
           when n.type in ('entry_created', 'comment_created', 'reaction_created') and n.entry_id is null then true
           when n.type = 'comment_created' and n.comment_id is null then true
           else false
         end,
         jr.status
    from public.notifications n
    left join public.profiles p on p.id = n.actor_id
    left join public.diaries d on d.id = n.diary_id
    left join public.join_requests jr on jr.id = n.request_id
   where n.user_id = auth.uid()
     and (p_before is null or n.created_at < p_before)
   order by n.created_at desc
   limit least(greatest(p_limit, 1), 100)
$$;

create or replace function public.mark_all_read()
returns void language sql security definer set search_path = public as $$
  update public.notifications set read_at = now() where user_id = auth.uid() and read_at is null
$$;

-- 기기 토큰 등록: 같은 기기에서 다른 계정으로 바뀌면 토큰 주인을 옮긴다
create or replace function public.register_push_token(p_token text, p_platform text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not exists (select 1 from public.profiles where id = auth.uid()) then
    raise exception 'not_member';
  end if;
  insert into public.push_tokens (token, user_id, platform, updated_at)
  values (p_token, auth.uid(), p_platform, now())
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
end $$;

create or replace function public.unregister_push_token(p_token text)
returns void language sql security definer set search_path = public as $$
  delete from public.push_tokens where token = p_token and user_id = auth.uid()
$$;

revoke execute on function public.notify(uuid, text, uuid, uuid, jsonb, uuid, uuid, uuid) from public, anon, authenticated;
revoke execute on function public.noti_snapshot(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.unread_count(uuid) from public, anon, authenticated;
revoke execute on function public.push_job(uuid) from public, anon, authenticated;
revoke execute on function public.post_push(jsonb) from public, anon, authenticated;
revoke execute on function public.reminder_jobs(timestamptz) from public, anon, authenticated;
revoke execute on function public.run_reminders() from public, anon, authenticated;
revoke execute on function public.purge_daily() from public, anon, authenticated;
revoke execute on function public.my_notifications(timestamptz, int) from public, anon;
revoke execute on function public.mark_all_read() from public, anon;
revoke execute on function public.register_push_token(text, text) from public, anon;
revoke execute on function public.unregister_push_token(text) from public, anon;
grant execute on function public.my_notifications(timestamptz, int) to authenticated;
grant execute on function public.mark_all_read() to authenticated;
grant execute on function public.register_push_token(text, text) to authenticated;
grant execute on function public.unregister_push_token(text) to authenticated;

-- ─────────────────────────────────────────────
-- 스케줄 작업(pg_cron): 리마인드 30분마다, 정리 매일 03:00 UTC
-- ─────────────────────────────────────────────
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net with schema extensions;
  end if;
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.schedule('reminder', '*/30 * * * *', 'select public.run_reminders()');
    perform cron.schedule('purge_daily', '0 3 * * *', 'select public.purge_daily()');
  end if;
end $$;
