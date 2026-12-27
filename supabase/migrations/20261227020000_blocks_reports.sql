-- 로드맵 10단계: 신고·차단(D2, E2, G4)과 푸시 미리보기 가림(G2) — 이슈 #9
-- 기준: docs/spec.md '열람 규칙' 5, 'blocks, reports, app_config', '접근 정책', docs/screens.md 공통 규칙 '권한·세션'
--
-- 차단은 한 행이 양방향으로 적용된다. 차단당한 쪽에는 아무것도 알리지 않으므로, 차단 여부를 묻는 함수는
-- API로 노출되지 않는 private 스키마에 둔다(RLS에서는 부를 수 있고 rpc로는 부를 수 없다).
-- 멤버 목록에서 사라지는 것 외에 "차단됨"을 알려 주는 값은 차단한 본인에게만 돌려준다.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- ─────────────────────────────────────────────
-- blocks, reports
-- ─────────────────────────────────────────────
create table public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index blocks_blocked on public.blocks (blocked_id);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  target_type text not null check (target_type in ('entry', 'comment', 'profile')),
  target_id uuid not null,
  reason text not null check (reason in ('abuse', 'photo', 'spam', 'etc')),
  memo text not null default '' check (char_length(memo) <= 1000), -- 앱은 grapheme 200자
  status text not null default 'open' check (status in ('open', 'reviewed')),
  created_at timestamptz not null default now(),
  unique (reporter_id, target_type, target_id)
);
create index reports_open on public.reports (created_at) where status = 'open';

alter table public.blocks enable row level security;
alter table public.reports enable row level security;
create policy blocks_read on public.blocks for select to authenticated using (blocker_id = auth.uid());
create policy blocks_delete on public.blocks for delete to authenticated
  using (blocker_id = auth.uid() and public.is_active_user());
revoke insert, update on public.blocks from authenticated;
create policy reports_read on public.reports for select to authenticated using (reporter_id = auth.uid());
revoke insert, update, delete on public.reports from authenticated;
revoke all on public.blocks, public.reports from anon;

-- ─────────────────────────────────────────────
-- 판정 함수(private)
-- ─────────────────────────────────────────────
create or replace function private.blocked(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.blocks
                  where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a))
$$;

create or replace function private.reported(p_user uuid, p_type text, p_target uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.reports
                  where reporter_id = p_user and target_type = p_type and target_id = p_target)
$$;

-- 알림을 보여도 되는가: 차단 관계인 사람이 만든 것, 신고한 일기·댓글에 대한 것은 숨긴다
create or replace function private.noti_visible(p_user uuid, p_actor uuid, p_entry uuid, p_comment uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select not (p_actor is not null and private.blocked(p_user, p_actor))
     and not (p_entry is not null and private.reported(p_user, 'entry', p_entry))
     and not (p_comment is not null and private.reported(p_user, 'comment', p_comment))
$$;

-- 묶음 리액션 알림의 인원: 받는 사람과 차단 관계인 사람은 뺀다(목록과 푸시가 함께 쓴다)
create or replace function private.actor_count(p_user uuid, p_snapshot jsonb, p_count int)
returns int language sql stable security definer set search_path = public as $$
  select case when p_snapshot ? 'actor_ids' then greatest(1, (
    select count(*)::int from jsonb_array_elements_text(p_snapshot -> 'actor_ids') a
     where not private.blocked(p_user, a::uuid))) else p_count end
$$;

create or replace function private.not_suspended()
returns boolean language sql stable security definer set search_path = public as $$
  select not exists (select 1 from public.profiles where id = auth.uid() and status = 'suspended')
$$;

revoke execute on all functions in schema private from public;
grant execute on all functions in schema private to authenticated;

-- ─────────────────────────────────────────────
-- 열람 규칙 5(차단) + 신고한 글 숨김 → entries·사진·댓글·리액션·프로필·알림
-- ─────────────────────────────────────────────


create or replace function public.entry_viewable(viewer uuid, p_diary uuid, p_date date, p_author uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select case
    when viewer is null then false
    when p_author = viewer then true
    when private.blocked(viewer, p_author) then false
    else exists (
      select 1
        from public.diary_members m
        join public.diaries d on d.id = m.diary_id
       where m.diary_id = p_diary and m.user_id = viewer
         and (
           exists (select 1 from public.entry_unlocks u
                    where u.diary_id = p_diary and u.user_id = viewer and u.entry_date = p_date)
           or p_date < public.user_today(viewer) - d.late_window_days
           or p_date < m.joined_date
         )
    )
  end
$$;

create or replace function public.can_view_entry(p_entry uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select not private.reported(auth.uid(), 'entry', e.id)
                          and public.entry_viewable(auth.uid(), e.diary_id, e.entry_date, e.author_id)
                     from public.entries e where e.id = p_entry), false)
$$;

-- entry_viewable은 열람자를 인자로 받아, 직접 부르면 남의 열람·차단 상태를 알 수 있다. 앱에서는 막고 정책은 본인용 함수를 쓴다
create or replace function private.i_can_view(p_diary uuid, p_date date, p_author uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.entry_viewable(auth.uid(), p_diary, p_date, p_author)
$$;
revoke execute on function private.i_can_view(uuid, date, uuid) from public;
grant execute on function private.i_can_view(uuid, date, uuid) to authenticated;

drop policy entries_read on public.entries;
revoke execute on function public.entry_viewable(uuid, uuid, date, uuid) from public, anon, authenticated;
create policy entries_read on public.entries for select to authenticated using (
  private.i_can_view(diary_id, entry_date, author_id)
  and not private.reported(auth.uid(), 'entry', id)
);

-- 차단 관계·신고한 일기는 잠김(locked)이 아니라 없는 일기로 답한다
create or replace function public.entry_status(p_entry uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  e public.entries;
begin
  select * into e from public.entries where id = p_entry;
  if e.id is null or not public.is_member(e.diary_id)
     or private.blocked(auth.uid(), e.author_id) or private.reported(auth.uid(), 'entry', e.id) then return jsonb_build_object('status', 'missing'); end if;
  return jsonb_build_object(
    'status', case when public.entry_viewable(auth.uid(), e.diary_id, e.entry_date, e.author_id) then 'viewable' else 'locked' end,
    'diary_id', e.diary_id,
    'entry_date', e.entry_date
  );
end $$;

drop policy comments_read on public.comments;
create policy comments_read on public.comments for select to authenticated using (
  public.can_view_entry(entry_id)
  and not private.blocked(auth.uid(), author_id)
  and not private.reported(auth.uid(), 'comment', id)
);
drop policy reactions_read on public.reactions;
create policy reactions_read on public.reactions for select to authenticated using (
  public.can_view_entry(entry_id) and not private.blocked(auth.uid(), user_id)
);
drop policy profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated using (
  id = auth.uid()
  or (
    exists (
      select 1 from public.diary_members me
      join public.diary_members them on them.diary_id = me.diary_id
      where me.user_id = auth.uid() and them.user_id = profiles.id
    )
    and not private.blocked(auth.uid(), id)
  )
);
drop policy notifications_read on public.notifications;
create policy notifications_read on public.notifications for select to authenticated
  using (user_id = auth.uid() and private.noti_visible(user_id, actor_id, entry_id, comment_id));

-- 같은 일기장 멤버라도 마지막 접속 시각·정지 상태·약관 동의 기록은 읽을 수 없다(서버 함수만 본다)
revoke select on public.profiles from authenticated, anon;
grant select (id, nickname, avatar_type, avatar_emoji, avatar_path, week_start) on public.profiles to authenticated;

-- 로그인 전(anon)에 부를 이유가 없는 함수
revoke execute on function public.is_active_user(uuid), public.is_member(uuid, uuid), public.is_owner(uuid, uuid),
  public.user_today(uuid), public.has_banned_word(text), public.entry_photo_readable(text), public.entry_photo_writable(text)
  from public, anon;
grant execute on function public.is_active_user(uuid), public.is_member(uuid, uuid), public.is_owner(uuid, uuid),
  public.user_today(uuid), public.has_banned_word(text), public.entry_photo_readable(text), public.entry_photo_writable(text)
  to authenticated;

-- 프로필 사진: 익명 가입이 자유로워 '로그인 사용자 읽기'는 전체 공개와 같다. 본인, 같은 일기장 멤버,
-- 대기 중인 참여 요청의 상대(주인 ↔ 요청자)만 읽는다. 못 읽으면 앱은 기본 아바타를 보여준다.
-- 차단 관계는 보지 않는다: 멤버 목록(E2)에서 사진만 사라지면 차단당한 것을 알 수 있다
create or replace function private.avatar_readable(object_name text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  target uuid;
begin
  if uid is null or object_name !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.jpg$' then return false; end if;
  target := left(object_name, 36)::uuid;
  return target = uid
    or exists (select 1 from public.diary_members a join public.diary_members b on b.diary_id = a.diary_id
                where a.user_id = uid and b.user_id = target)
    or exists (select 1 from public.join_requests r join public.diaries d on d.id = r.diary_id
                where r.status = 'pending'
                  and ((r.user_id = uid and d.owner_id = target) or (r.user_id = target and d.owner_id = uid)));
end $$;
revoke execute on function private.avatar_readable(text) from public;
grant execute on function private.avatar_readable(text) to authenticated;
drop policy avatars_read on storage.objects;
create policy avatars_read on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and private.avatar_readable(name));

-- 정지된 계정의 쓰기(T26): 남아 있던 본인 행 수정 정책에도 적용
drop policy user_settings_self on public.user_settings;
create policy user_settings_read on public.user_settings for select to authenticated using (user_id = auth.uid());
create policy user_settings_update on public.user_settings for update to authenticated
  using (user_id = auth.uid() and public.is_active_user()) with check (user_id = auth.uid());
drop policy diary_members_update_self on public.diary_members;
create policy diary_members_update_self on public.diary_members for update to authenticated
  using (user_id = auth.uid() and public.is_active_user()) with check (user_id = auth.uid());
-- 아바타는 프로필을 만들기 전에도 올리므로 '정지 아님'만 본다
create policy avatars_not_suspended on storage.objects as restrictive for insert to authenticated
  with check (bucket_id <> 'avatars' or private.not_suspended());
create policy avatars_not_suspended_update on storage.objects as restrictive for update to authenticated
  using (bucket_id <> 'avatars' or private.not_suspended());

-- ─────────────────────────────────────────────
-- 목록·집계에서 제외
-- ─────────────────────────────────────────────

create or replace function public.add_comment(p_entry uuid, p_content text)
returns public.comments language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  body text := btrim(coalesce(p_content, ''));
  e public.entries;
  c public.comments;
begin
  if uid is null then raise exception 'not_member'; end if;
  if not public.is_active_user(uid) then raise exception 'suspended'; end if;
  select * into e from public.entries where id = p_entry;
  if e.id is null then raise exception 'entry_not_found'; end if;
  if not public.is_member(e.diary_id, uid) then raise exception 'not_member'; end if;
  if not public.can_view_entry(e.id) then raise exception 'entry_not_found'; end if;
  if body = '' then raise exception 'too_short'; end if;
  if exists (select 1 from public.comments x where x.author_id = uid and x.created_at > now() - interval '5 seconds') then
    raise exception 'rate_limited';
  end if;
  insert into public.comments (entry_id, author_id, content) values (p_entry, uid, body) returning * into c;
  update public.diaries set last_activity_at = now() where id = e.diary_id;
  return c;
end $$;

create or replace function public.set_reaction(p_entry uuid, p_reaction text)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  e public.entries;
begin
  if uid is null then raise exception 'not_member'; end if;
  if not public.is_active_user(uid) then raise exception 'suspended'; end if;
  select * into e from public.entries where id = p_entry;
  if e.id is null then raise exception 'entry_not_found'; end if;
  if not public.is_member(e.diary_id, uid) then raise exception 'not_member'; end if;
  if not public.can_view_entry(e.id) then raise exception 'entry_not_found'; end if;
  if p_reaction is null then
    delete from public.reactions where entry_id = p_entry and user_id = uid;
  else
    insert into public.reactions (entry_id, user_id, reaction) values (p_entry, uid, p_reaction)
    on conflict (entry_id, user_id) do update set reaction = excluded.reaction, created_at = now();
  end if;
end $$;

create or replace function public.diary_entries_meta(p_diary uuid, p_from date, p_to date)
returns table (
  entry_date date, author_id uuid, viewable boolean, entry_id uuid, emotion text,
  is_late boolean, edited boolean, reaction_count int, comment_count int
)
language plpgsql stable security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or not public.is_member(p_diary, uid) then raise exception 'not_member'; end if;
  if p_to - p_from > 400 then raise exception 'date_out_of_range'; end if;
  return query
    select e.entry_date, e.author_id, v.ok,
           case when v.ok then e.id end,
           case when v.ok then e.emotion end,
           case when v.ok then e.is_late end,
           case when v.ok then e.edited end,
           case when v.ok then (select count(*)::int from public.reactions r
                               where r.entry_id = e.id and not private.blocked(uid, r.user_id)) end,
           case when v.ok then (select count(*)::int from public.comments c
                               where c.entry_id = e.id and not private.blocked(uid, c.author_id)
                                 and not private.reported(uid, 'comment', c.id)) end
      from public.entries e
      cross join lateral (select public.entry_viewable(uid, e.diary_id, e.entry_date, e.author_id) as ok) v
     where e.diary_id = p_diary and e.entry_date between p_from and p_to
       and not private.blocked(uid, e.author_id) and not private.reported(uid, 'entry', e.id)
     order by e.entry_date, e.created_at;
end $$;

-- member_count는 실제 인원(정원·위임 판단용), members와 today_count는 차단 관계를 뺀 값
create or replace function public.my_diaries()
returns table (
  id uuid, name text, cover_color text, is_shared boolean, late_window_days smallint, invite_code text,
  owner_id uuid, created_date date, last_activity_at timestamptz, role text, pinned boolean, muted boolean,
  joined_date date, member_count int, members jsonb, wrote_today boolean, today_count int,
  recent_emotions text[], pending_requests int
)
language sql stable security definer set search_path = public as $$
  with me as (select auth.uid() as uid, public.user_today(auth.uid()) as today)
  select
    d.id, d.name, d.cover_color, d.is_shared, d.late_window_days, d.invite_code::text,
    d.owner_id, d.created_date, d.last_activity_at,
    m.role, m.pinned, m.muted, m.joined_date,
    (select count(*)::int from public.diary_members x where x.diary_id = d.id),
    (select coalesce(jsonb_agg(jsonb_build_object(
              'user_id', p.id, 'nickname', p.nickname, 'avatar_type', p.avatar_type,
              'avatar_emoji', p.avatar_emoji, 'avatar_path', p.avatar_path, 'role', x.role,
              'joined_date', x.joined_date)
            order by (x.user_id = me.uid) desc, (x.role = 'owner') desc, x.joined_at), '[]'::jsonb)
       from public.diary_members x join public.profiles p on p.id = x.user_id
      where x.diary_id = d.id and not private.blocked(me.uid, x.user_id)),
    exists (select 1 from public.entries e
             where e.diary_id = d.id and e.author_id = me.uid and e.entry_date = me.today),
    (select count(*)::int from public.entries e
      where e.diary_id = d.id and e.entry_date = me.today
        and not private.blocked(me.uid, e.author_id) and not private.reported(me.uid, 'entry', e.id)),
    coalesce((select array_agg(x.emotion order by x.entry_date desc)
                from (select e.emotion, e.entry_date from public.entries e
                       where e.diary_id = d.id and e.author_id = me.uid
                       order by e.entry_date desc limit 7) x), '{}'::text[]),
    case when m.role = 'owner' then
      (select count(*)::int from public.join_requests r
        where r.diary_id = d.id and r.status = 'pending' and r.created_at > now() - interval '30 days')
    else 0 end
  from me
  join public.diary_members m on m.user_id = me.uid
  join public.diaries d on d.id = m.diary_id
  order by m.pinned desc, d.last_activity_at desc
$$;

-- [E2][E3][G4] 멤버 관리·위임용 전체 멤버. 차단해도 같은 일기장에는 남아 있으므로 여기서는 빼지 않는다
create or replace function public.diary_member_list(p_diaries uuid[])
returns table (diary_id uuid, user_id uuid, nickname text, avatar_type text, avatar_emoji text, avatar_path text,
               role text, joined_date date)
language sql stable security definer set search_path = public as $$
  select m.diary_id, p.id, p.nickname, p.avatar_type, p.avatar_emoji, p.avatar_path, m.role, m.joined_date
    from public.diary_members m join public.profiles p on p.id = m.user_id
   where m.diary_id = any (p_diaries) and public.is_member(m.diary_id)
   order by m.diary_id, (m.user_id = auth.uid()) desc, (m.role = 'owner') desc, m.joined_at
$$;


-- [B3] 차단 관계인 주인의 일기장은 없는 코드와 똑같이 답한다(이미 멤버면 그대로 already_member)
create or replace function public.find_diary_by_code(p_code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  code text := upper(btrim(coalesce(p_code, '')));
  d public.diaries;
  owner public.profiles;
  cnt int;
  pending uuid;
  locked int;
  v_status text := 'ok';
begin
  if uid is null then raise exception 'not_member'; end if;
  if not public.is_active_user(uid) then raise exception 'suspended'; end if;

  locked := public.code_locked_seconds(uid);
  if locked > 0 then return jsonb_build_object('status', 'code_locked', 'locked_seconds', locked); end if;

  select * into d from public.diaries where invite_code = code and is_shared
     and (public.is_member(id, uid) or not private.blocked(uid, owner_id));
  if d.id is null then
    perform public.record_code_failure(uid);
    locked := public.code_locked_seconds(uid);
    return jsonb_build_object('status', case when locked > 0 then 'code_locked' else 'code_invalid' end, 'locked_seconds', locked);
  end if;
  update public.code_failures set fail_count = 0 where user_id = uid;

  perform public.expire_stale_requests(d.id, uid);
  select * into owner from public.profiles where id = d.owner_id;
  select count(*) into cnt from public.diary_members where diary_id = d.id;
  select id into pending from public.join_requests where diary_id = d.id and user_id = uid and status = 'pending';

  if public.is_member(d.id, uid) then v_status := 'already_member';
  elsif pending is not null then v_status := 'request_pending';
  elsif cnt >= d.max_members then v_status := 'diary_full';
  elsif exists (select 1 from public.join_requests r where r.diary_id = d.id and r.user_id = uid
                  and r.status = 'rejected' and r.decided_at > now() - interval '24 hours') then v_status := 'reject_cooldown';
  end if;

  return jsonb_build_object(
    'status', v_status,
    'diary_id', d.id,
    'name', d.name,
    'cover_color', d.cover_color,
    'owner_nickname', owner.nickname,
    'owner_avatar_type', owner.avatar_type,
    'owner_avatar_emoji', owner.avatar_emoji,
    'owner_avatar_path', owner.avatar_path,
    'member_count', cnt,
    'max_members', d.max_members,
    'request_id', pending
  );
end $$;

-- [B3] 없는 코드·잠긴 상태는 오류 대신 null. 오류로 끝내면 find_diary_by_code가 적은 실패 횟수까지 되돌려져
-- 이 함수를 직접 부르는 방법으로 10회 제한을 피할 수 있다
create or replace function public.request_join(p_code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  info jsonb := public.find_diary_by_code(p_code);
  st text := info ->> 'status';
  new_id uuid;
begin
  if st in ('code_invalid', 'code_locked') then return null; end if;
  if st <> 'ok' then raise exception '%', st; end if;
  insert into public.join_requests (diary_id, user_id) values ((info ->> 'diary_id')::uuid, auth.uid())
  returning id into new_id;
  return new_id;
exception when unique_violation then
  raise exception 'request_pending';
end $$;

-- [E2] blocked는 주인 본인이 차단한 경우만. 상대가 나를 차단한 사실은 알리지 않는다
create or replace function public.diary_join_requests(p_diary uuid)
returns table (id uuid, user_id uuid, nickname text, avatar_type text, avatar_emoji text, avatar_path text,
               created_at timestamptz, former_member boolean, blocked boolean)
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_owner(p_diary) then raise exception 'not_member'; end if;
  perform public.expire_stale_requests(p_diary, null);
  return query
    select r.id, p.id, p.nickname, p.avatar_type, p.avatar_emoji, p.avatar_path, r.created_at,
           exists (select 1 from public.member_history h where h.diary_id = p_diary and h.user_id = r.user_id),
           exists (select 1 from public.blocks b where b.blocker_id = auth.uid() and b.blocked_id = r.user_id)
      from public.join_requests r join public.profiles p on p.id = r.user_id
     where r.diary_id = p_diary and r.status = 'pending'
     order by r.created_at;
end $$;

-- ─────────────────────────────────────────────
-- 알림: 차단 관계인 사람의 행동, 받는 사람이 신고한 글에 대해서는 만들지 않는다
-- ─────────────────────────────────────────────

create or replace function public.notify(
  p_user uuid, p_type text, p_diary uuid, p_actor uuid, p_snapshot jsonb,
  p_entry uuid default null, p_comment uuid default null, p_request uuid default null
) returns void language plpgsql security definer set search_path = public as $$
begin
  if p_user is null or p_user = p_actor then return; end if;
  if not exists (select 1 from public.profiles where id = p_user) then return; end if;
  if not private.noti_visible(p_user, p_actor, p_entry, p_comment) then return; end if;
  insert into public.notifications (user_id, type, diary_id, entry_id, comment_id, request_id, actor_id, snapshot)
  values (p_user, p_type, p_diary, p_entry, p_comment, p_request, p_actor, coalesce(p_snapshot, '{}'));
end $$;

create or replace function public.on_reaction_created()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  e public.entries;
  existing public.notifications;
  actors jsonb;
begin
  select * into e from public.entries where id = new.entry_id;
  if e.author_id = new.user_id or private.blocked(e.author_id, new.user_id) then return null; end if;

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

create or replace function public.unread_count(p_user uuid)
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.notifications where user_id = p_user and read_at is null
     and private.noti_visible(user_id, actor_id, entry_id, comment_id)
$$;

create or replace function public.my_notifications(p_before timestamptz default null, p_limit int default 30)
returns table (
  id uuid, type text, diary_id uuid, entry_id uuid, comment_id uuid, request_id uuid,
  actor_id uuid, actor_count int, snapshot jsonb, read_at timestamptz, created_at timestamptz,
  actor_avatar_type text, actor_avatar_emoji text, actor_avatar_path text,
  diary_cover text, gone boolean, request_status text
)
language sql stable security definer set search_path = public as $$
  select n.id, n.type, n.diary_id, n.entry_id, n.comment_id, n.request_id,
         n.actor_id,
         private.actor_count(n.user_id, n.snapshot, n.actor_count),
         n.snapshot, n.read_at, n.created_at,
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
     and private.noti_visible(n.user_id, n.actor_id, n.entry_id, n.comment_id)
     and (p_before is null or n.created_at < p_before)
   order by n.created_at desc
   limit least(greatest(p_limit, 1), 100)
$$;

-- ─────────────────────────────────────────────
-- 푸시 미리보기 가림(G2): 앱 잠금을 켠 기기의 토큰만 "새 소식이 있어요"로 보낸다.
-- PIN은 보내지 않고, 이 기기에서 미리보기를 가릴지 여부만 저장한다
-- ─────────────────────────────────────────────
alter table public.push_tokens add column masked boolean not null default false;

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
    'masked', (select coalesce(jsonb_agg(token), '[]'::jsonb) from public.push_tokens where user_id = n.user_id and masked),
    'type', n.type,
    'snapshot', n.snapshot,
    'actor_count', private.actor_count(n.user_id, n.snapshot, n.actor_count),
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
               and e.entry_date = o.today and e.author_id <> o.user_id
               and not private.blocked(o.user_id, e.author_id)
               and not private.reported(o.user_id, 'entry', e.id)) as written,
           (select array_agg(token) from public.push_tokens t where t.user_id = o.user_id) as tokens
      from open_diaries o
     group by o.user_id, o.today
  loop
    update public.user_settings set reminder_sent_on = r.today where user_id = r.user_id;
    jobs := jobs || jsonb_build_array(jsonb_build_object(
      'tokens', to_jsonb(r.tokens),
      'masked', (select coalesce(jsonb_agg(token), '[]'::jsonb) from public.push_tokens where user_id = r.user_id and masked),
      'type', 'reminder',
      'snapshot', jsonb_build_object('count', r.written),
      'actor_count', 0,
      'badge', public.unread_count(r.user_id),
      'data', jsonb_build_object('type', 'reminder')
    ));
  end loop;
  return jobs;
end $$;

drop function public.register_push_token(text, text);
create or replace function public.register_push_token(p_token text, p_platform text, p_masked boolean default false)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not exists (select 1 from public.profiles where id = auth.uid()) then
    raise exception 'not_member';
  end if;
  insert into public.push_tokens (token, user_id, platform, masked, updated_at)
  values (p_token, auth.uid(), p_platform, p_masked, now())
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform,
    masked = excluded.masked, updated_at = now();
end $$;

-- ─────────────────────────────────────────────
-- 앱 RPC: 차단·신고
-- ─────────────────────────────────────────────
-- [D2] 차단: 같은 일기장에 있는 사람만
create or replace function public.block_user(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or p_user is null or p_user = uid then raise exception 'not_member'; end if;
  if not public.is_active_user(uid) then raise exception 'suspended'; end if;
  if not exists (select 1 from public.diary_members a join public.diary_members b on b.diary_id = a.diary_id
                  where a.user_id = uid and b.user_id = p_user) then
    raise exception 'not_member';
  end if;
  insert into public.blocks (blocker_id, blocked_id) values (uid, p_user) on conflict do nothing;
end $$;

-- [G4] 내가 차단한 사람. 프로필은 차단 중에 직접 읽을 수 없어 함께 돌려준다
create or replace function public.my_blocks()
returns table (user_id uuid, nickname text, avatar_type text, avatar_emoji text, avatar_path text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.nickname, p.avatar_type, p.avatar_emoji, p.avatar_path, b.created_at
    from public.blocks b join public.profiles p on p.id = b.blocked_id
   where b.blocker_id = auth.uid()
   order by b.created_at desc
$$;

-- [D2] 신고: 지금 볼 수 있는 남의 글만. 신고한 글은 바로 안 보이게 되므로 중복 확인을 먼저 한다
create or replace function public.report_target(p_type text, p_target uuid, p_reason text, p_memo text default '')
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  c public.comments;
  author uuid;
begin
  if uid is null then raise exception 'not_member'; end if;
  if not public.is_active_user(uid) then raise exception 'suspended'; end if;
  if private.reported(uid, p_type, p_target) then raise exception 'already_reported'; end if;

  if p_type = 'entry' then
    select author_id into author from public.entries where id = p_target;
    if author is null or not public.can_view_entry(p_target) then raise exception 'entry_not_found'; end if;
  elsif p_type = 'comment' then
    select * into c from public.comments where id = p_target;
    author := c.author_id;
    if author is null or not public.can_view_entry(c.entry_id) or private.blocked(uid, author) then
      raise exception 'entry_not_found';
    end if;
  else
    author := p_target;
    if not exists (select 1 from public.diary_members a join public.diary_members b on b.diary_id = a.diary_id
                    where a.user_id = uid and b.user_id = p_target) then raise exception 'not_member'; end if;
  end if;
  if author = uid then raise exception 'entry_not_found'; end if;

  insert into public.reports (reporter_id, target_type, target_id, reason, memo)
  values (uid, p_type, p_target, p_reason, btrim(coalesce(p_memo, '')));
exception when unique_violation then
  raise exception 'already_reported';
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'diary_member_list(uuid[])', 'block_user(uuid)', 'my_blocks()', 'report_target(text, uuid, text, text)',
    'register_push_token(text, text, boolean)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
