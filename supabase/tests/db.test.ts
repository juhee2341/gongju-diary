/**
 * Docker 없이 마이그레이션·RLS·RPC를 검증한다.
 * PGlite(임베디드 Postgres)에 Supabase의 auth/storage 스키마와 역할을 최소한으로 흉내 낸 뒤
 * supabase/migrations/*.sql을 순서대로 적용하고 authenticated 역할로 쿼리한다.
 * 실제 Supabase와 다를 수 있는 부분(Storage API, auth 내부)은 dev 프로젝트에서 다시 확인한다.
 */
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import fs from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

const MIGRATIONS = path.resolve(import.meta.dirname, '../migrations');
const A = '11111111-1111-1111-1111-111111111111';
const B = '22222222-2222-2222-2222-222222222222';

let db: PGlite;

async function as<T = Record<string, unknown>>(uid: string, sql: string): Promise<T[]> {
  await db.exec(`set role authenticated; select set_config('request.uid', '${uid}', false);`);
  try {
    return (await db.query<T>(sql)).rows;
  } finally {
    await db.exec('reset role;');
  }
}

const completeProfile = (nick: string, tz: string) =>
  `select complete_profile('${nick}','emoji','👸',null,'2026-11-25',now(),'${tz}','나의 공주일기')`;

beforeAll(async () => {
  db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth; create schema storage;
    create table auth.users (id uuid primary key, is_anonymous boolean default true, created_at timestamptz default now());
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
    create table storage.buckets (id text primary key, name text, public boolean);
    create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text,
      owner_id text default nullif(current_setting('request.uid', true), ''), created_at timestamptz default now());
    alter table storage.objects enable row level security;
    grant usage on schema public, auth, storage to authenticated, anon;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant all on functions to anon, authenticated;
    grant all on storage.objects, storage.buckets to authenticated;
  `);
  for (const f of fs.readdirSync(MIGRATIONS).filter((n) => n.endsWith('.sql')).sort()) {
    await db.exec(fs.readFileSync(path.join(MIGRATIONS, f), 'utf8'));
  }
  await db.exec(`insert into auth.users values ('${A}'), ('${B}');`);
}, 60_000);

describe('[A1] touch_session', () => {
  it('프로필 없으면 has_profile=false', async () => {
    const [row] = await as(A, `select * from touch_session('Asia/Seoul')`);
    expect(row).toMatchObject({ has_profile: false });
  });
});

describe('[A4] complete_profile', () => {
  it('프로필·설정·"나의 공주일기"를 만들고, 다시 불러도 중복 생성하지 않는다', async () => {
    await as(A, completeProfile('공주A', 'Asia/Seoul'));
    await as(A, completeProfile('공주A', 'Asia/Seoul'));
    const diaries = await as(A, `select name, is_shared, late_window_days, invite_code, cover_color from diaries`);
    expect(diaries).toEqual([
      { name: '나의 공주일기', is_shared: false, late_window_days: 7, invite_code: null, cover_color: 'cover_1' },
    ]);
    expect(await as(A, `select role from diary_members`)).toEqual([{ role: 'owner' }]);
    const [touch] = await as(A, `select * from touch_session('Asia/Seoul')`);
    expect(touch).toMatchObject({ has_profile: true, status: 'active', terms_version: '2026-11-25' });
  });

  it('다른 사용자의 프로필·일기장은 보이지 않는다', async () => {
    await as(B, completeProfile('공주B', 'America/Los_Angeles'));
    expect(await as(B, `select nickname from profiles`)).toEqual([{ nickname: '공주B' }]);
    expect(await as(B, `select count(*)::int as n from diaries`)).toEqual([{ n: 1 }]);
  });

  it('status·약관 컬럼은 직접 수정할 수 없고, 남의 행은 수정되지 않는다', async () => {
    await expect(as(B, `update profiles set status='suspended' where id='${B}'`)).rejects.toThrow(/permission denied/);
    expect(await as(B, `update profiles set nickname='x' where id='${A}' returning id`)).toEqual([]);
  });
});

describe('[B2] create_diary', () => {
  it('함께 쓰기는 6자리 초대 코드(O·I 제외), 다른 사람에게는 안 보임', async () => {
    await as(A, `select create_diary('우리 일기장','cover_3',true,3::smallint)`);
    const [d] = await as<{ late_window_days: number; ok: boolean }>(
      A,
      `select late_window_days, invite_code ~ '^[A-HJ-NP-Z2-9]{6}$' as ok from diaries where is_shared`,
    );
    expect(d).toEqual({ late_window_days: 3, ok: true });
    expect(await as(B, `select count(*)::int as n from diaries where is_shared`)).toEqual([{ n: 0 }]);
  });

  it('금지어가 있으면 banned_word', async () => {
    await db.exec(`update app_config set value='["나쁜말"]' where key='banned_words'`);
    await expect(as(A, `select create_diary('나쁜말 일기','cover_1',false,7::smallint)`)).rejects.toThrow('banned_word');
    await db.exec(`update app_config set value='[]' where key='banned_words'`);
  });
});

describe('[A3] agree_terms', () => {
  it('RPC로만 약관 버전 갱신', async () => {
    await as(A, `select agree_terms('2027-01-01')`);
    expect(await as(A, `select terms_version from touch_session('Asia/Seoul')`)).toEqual([{ terms_version: '2027-01-01' }]);
    await expect(as(A, `update profiles set terms_version='x' where id='${A}'`)).rejects.toThrow(/permission denied/);
  });
});

describe('[B1] my_diaries', () => {
  it('내 일기장만, 고정 먼저 정렬, 멤버 정보 포함', async () => {
    const rows = await as<{ name: string; role: string; member_count: number; members: Array<{ nickname: string }> }>(
      A,
      `select name, role, member_count, members from my_diaries()`,
    );
    expect(rows.map((r) => r.name).sort()).toEqual(['나의 공주일기', '우리 일기장']);
    expect(rows.every((r) => r.role === 'owner' && r.member_count === 1)).toBe(true);
    expect(rows[0]!.members[0]!.nickname).toBe('공주A');

    await as(A, `update diary_members set pinned = true where diary_id = (select id from diaries where name='나의 공주일기')`);
    const [first] = await as<{ name: string; pinned: boolean }>(A, `select name, pinned from my_diaries()`);
    expect(first).toEqual({ name: '나의 공주일기', pinned: true });
    expect(await as(B, `select name from my_diaries()`)).toEqual([{ name: '나의 공주일기' }]);
  });
});

describe('[E1] 일기장 설정', () => {
  let solo = '';
  let shared = '';
  beforeAll(async () => {
    const rows = await as<{ id: string; is_shared: boolean }>(A, `select id, is_shared from diaries`);
    solo = `'${rows.find((r) => !r.is_shared)!.id}'::uuid`;
    shared = `'${rows.find((r) => r.is_shared)!.id}'::uuid`;
  });

  it('이름·커버는 주인이 직접 수정, 금지어는 트리거로 거부', async () => {
    await as(A, `update diaries set name='  새 이름 ', cover_color='cover_5' where id=${shared}`);
    expect(await as(A, `select name, cover_color from diaries where id=${shared}`)).toEqual([
      { name: '새 이름', cover_color: 'cover_5' },
    ]);
    await as(A, `update diaries set name='우리 일기장' where id=${shared}`);
    await db.exec(`update app_config set value='["나쁜말"]' where key='banned_words'`);
    await expect(as(A, `update diaries set name='나쁜말' where id=${shared}`)).rejects.toThrow('banned_word');
    await expect(as(A, `update profiles set nickname='나쁜말공주' where id='${A}'`)).rejects.toThrow('banned_word');
    await db.exec(`update app_config set value='[]' where key='banned_words'`);
  });

  it('늦게 쓰기 기간은 RPC로만, 함께 쓰기·주인만', async () => {
    await expect(as(A, `update diaries set late_window_days=1 where id=${shared}`)).rejects.toThrow(/permission denied/);
    await as(A, `select set_late_window(${shared}, 7::smallint)`);
    expect(await as(A, `select late_window_days from diaries where id=${shared}`)).toEqual([{ late_window_days: 7 }]);
    await expect(as(A, `select set_late_window(${solo}, 1::smallint)`)).rejects.toThrow('not_member');
    await expect(as(A, `select set_late_window(${shared}, 5::smallint)`)).rejects.toThrow('date_out_of_range');
    await expect(as(B, `select set_late_window(${shared}, 1::smallint)`)).rejects.toThrow('not_member');
  });

  it('초대 코드 재발급', async () => {
    const [before] = await as<{ invite_code: string }>(A, `select invite_code from diaries where id=${shared}`);
    const [after] = await as<{ code: string }>(A, `select regenerate_invite_code(${shared}) as code`);
    expect(after!.code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    expect(after!.code).not.toBe(before!.invite_code);
    await expect(as(B, `select regenerate_invite_code(${shared})`)).rejects.toThrow('not_member');
  });

  it('혼자 쓰기 → 함께 쓰기 전환', async () => {
    const [r] = await as<{ code: string }>(A, `select convert_to_shared(${solo}, 3::smallint) as code`);
    expect(r!.code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    expect(await as(A, `select is_shared, late_window_days from diaries where id=${solo}`)).toEqual([
      { is_shared: true, late_window_days: 3 },
    ]);
  });

  it('muted·pinned는 본인 행만', async () => {
    await as(A, `update diary_members set muted=true where diary_id=${shared}`);
    expect(await as(A, `select muted from diary_members where diary_id=${shared}`)).toEqual([{ muted: true }]);
    await expect(as(A, `update diary_members set role='member' where diary_id=${shared}`)).rejects.toThrow(/permission denied/);
  });
});

describe('avatars 버킷', () => {
  it('본인 경로만 쓸 수 있다', async () => {
    expect(await as(A, `insert into storage.objects (bucket_id,name) values ('avatars','${A}.jpg') returning name`)).toEqual([
      { name: `${A}.jpg` },
    ]);
    await expect(as(A, `insert into storage.objects (bucket_id,name) values ('avatars','${B}.jpg')`)).rejects.toThrow(
      /row-level security/,
    );
  });
});

describe('[D1] save_entry — 3단계', () => {
  let diary = ''; // A의 함께 쓰기 일기장(기간 7일)
  const today = `public.user_today('${A}')`;
  const id = (n: number) => `'00000000-0000-4000-8000-00000000000${n}'::uuid`;
  const save = (n: number, date: string, content: string, photos = `'{}'::text[]`, deviceToday = today) =>
    `select id, is_late, edited from save_entry(${id(n)}, '${diary}'::uuid, ${date}, 'happy', '${content}', ${photos}, ${deviceToday})`;

  beforeAll(async () => {
    const [d] = await as<{ id: string }>(A, `select id from diaries where is_shared and late_window_days = 7`);
    diary = d!.id;
    // 참여일을 과거로 돌려 늦게 쓰기 범위를 확인할 수 있게 한다(테스트 전용)
    await db.exec(`update diary_members set joined_date = ${today} - 30 where diary_id = '${diary}'`);
  });

  it('오늘 일기 저장 + 열림 기록 + 오늘 작성 리본', async () => {
    expect(await as(A, save(1, today, '오늘은 좋은 날'))).toEqual([
      { id: '00000000-0000-4000-8000-000000000001', is_late: false, edited: false },
    ]);
    expect(await as(A, `select count(*)::int as n from entry_unlocks where diary_id='${diary}'`)).toEqual([{ n: 1 }]);
    const [row] = await as<{ wrote_today: boolean; today_count: number; recent_emotions: string[] }>(
      A,
      `select wrote_today, today_count, recent_emotions from my_diaries() where id='${diary}'`,
    );
    expect(row).toEqual({ wrote_today: true, today_count: 1, recent_emotions: ['happy'] });
  });

  it('T15 같은 날짜 두 번 → entry_exists', async () => {
    await expect(as(A, save(2, today, '다른 기기에서 저장'))).rejects.toThrow('entry_exists');
  });

  it('T17 사진 없이 4자 → too_short', async () => {
    await expect(as(A, save(3, `${today} - 1`, '네글자다'))).rejects.toThrow('too_short');
  });

  it('T4 기간 안 늦은 일기, T5 기간 밖 거부, 미래 거부', async () => {
    expect(await as(A, save(3, `${today} - 7`, '일주일 전 일기'))).toEqual([
      { id: '00000000-0000-4000-8000-000000000003', is_late: true, edited: false },
    ]);
    await expect(as(A, save(4, `${today} - 8`, '여드레 전 일기'))).rejects.toThrow('date_out_of_range');
    await expect(as(A, save(4, `${today} + 1`, '내일 일기예요'))).rejects.toThrow('date_out_of_range');
  });

  it('기기 날짜가 이틀 이상 다르면 device_date_invalid', async () => {
    await expect(as(A, save(4, today, '기기 날짜 이상', `'{}'::text[]`, `${today} + 2`))).rejects.toThrow('device_date_invalid');
  });

  it('수정은 edited=true, 날짜 유지', async () => {
    expect(await as(A, save(1, `${today} - 1`, '고쳐 쓴 오늘 일기'))).toEqual([
      { id: '00000000-0000-4000-8000-000000000001', is_late: false, edited: true },
    ]);
    expect(await as(A, `select entry_date = ${today} as same from entries where id=${id(1)}`)).toEqual([{ same: true }]);
  });

  it('사진만 있는 일기, 사진 경로는 {diary}/{entry}/n.jpg만', async () => {
    const good = `array['${diary}/00000000-0000-4000-8000-000000000005/1.jpg']`;
    expect((await as(A, save(5, `${today} - 2`, '', good))).length).toBe(1);
    const bad = `array['${diary}/other/1.jpg']`;
    await expect(as(A, save(6, `${today} - 3`, '', bad))).rejects.toThrow('entry_not_found');
  });

  it('남의 일기는 읽기·수정·삭제 불가, 멤버 아니면 저장 불가', async () => {
    expect(await as(B, `select count(*)::int as n from entries`)).toEqual([{ n: 0 }]);
    await expect(as(B, save(1, today, '남의 일기 고치기'))).rejects.toThrow('not_member');
    expect(await as(B, `delete from entries where id=${id(1)} returning id`)).toEqual([]);
    await expect(as(A, `insert into entries (id, diary_id, author_id, entry_date, emotion, content) values (gen_random_uuid(), '${diary}', '${A}', ${today} - 4, 'sad', '직접 넣기')`)).rejects.toThrow(/permission denied/);
  });

  it('T3 삭제해도 열림은 유지, 같은 날짜 다시 쓰기 가능', async () => {
    expect((await as(A, `delete from entries where id=${id(1)} returning id`)).length).toBe(1);
    expect(await as(A, `select count(*)::int as n from entry_unlocks where diary_id='${diary}' and entry_date=${today}`)).toEqual([{ n: 1 }]);
    expect((await as(A, save(7, today, '다시 쓴 오늘 일기'))).length).toBe(1);
  });

  it('entry-photos: 멤버만 업로드, 일기가 생기면 작성자만', async () => {
    const path = (n: number) => `${diary}/00000000-0000-4000-8000-00000000000${n}/1.jpg`;
    expect(await as(A, `insert into storage.objects (bucket_id,name) values ('entry-photos','${path(9)}') returning name`)).toHaveLength(1);
    await expect(as(B, `insert into storage.objects (bucket_id,name) values ('entry-photos','${path(8)}')`)).rejects.toThrow(/row-level security/);
    await expect(as(A, `insert into storage.objects (bucket_id,name) values ('entry-photos','${diary}/x/1.jpg')`)).rejects.toThrow(/row-level security/);
    expect(await as(B, `select count(*)::int as n from storage.objects where bucket_id='entry-photos'`)).toEqual([{ n: 0 }]);
  });
});

describe('[C1~C4] diary_entries_meta — 4단계', () => {
  let diary = '';
  const today = `public.user_today('${A}')`;
  beforeAll(async () => {
    const [d] = await as<{ id: string }>(A, `select id from diaries where is_shared and late_window_days = 7`);
    diary = d!.id;
    // 참여 기능(5단계) 전이라 테스트에서 직접 멤버로 넣는다
    await db.exec(`insert into diary_members (diary_id, user_id, role, joined_date) values ('${diary}', '${B}', 'member', ${today} - 30)`);
    await as(
      B,
      // A가 아직 쓰지 않은 날짜(A 기준 어제) — 6단계 규칙에서도 잠김이어야 한다.
      // B(LA)의 오늘로 계산하면 서울과 날짜가 다른 시간대(KST 0~17시)에 A가 쓴 날과 겹친다
      `select save_entry('00000000-0000-4000-8000-0000000000b1'::uuid, '${diary}'::uuid, ${today} - 1, 'sad', 'B가 쓴 비밀 일기', '{}'::text[], public.user_today('${B}'))`,
    );
  });

  it('내 일기는 감정까지, 내가 안 쓴 날의 남의 일기는 작성자·날짜만(잠김)', async () => {
    const rows = await as<{ author_id: string; viewable: boolean; entry_id: string | null; emotion: string | null }>(
      A,
      `select author_id, viewable, entry_id, emotion from diary_entries_meta('${diary}', ${today} - 10, ${today} + 1) order by author_id`,
    );
    const mine = rows.filter((r) => r.author_id === A);
    const theirs = rows.filter((r) => r.author_id === B);
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.every((r) => r.viewable && r.entry_id && r.emotion)).toBe(true);
    expect(theirs).toEqual([{ author_id: B, viewable: false, entry_id: null, emotion: null }]);
  });

  it('멤버 아니면 not_member, 기간이 400일 넘으면 거부', async () => {
    const [solo] = await as<{ id: string }>(A, `select id from diaries where late_window_days = 3`);
    await expect(as(B, `select * from diary_entries_meta('${solo!.id}', ${today} - 1, ${today})`)).rejects.toThrow('not_member');
    await expect(as(A, `select * from diary_entries_meta('${diary}', ${today} - 500, ${today})`)).rejects.toThrow('date_out_of_range');
  });

  it('my_diaries 멤버 순서: 나 → 주인 → 참여순, 참여일 포함', async () => {
    const [row] = await as<{ members: Array<{ user_id: string; joined_date: string }> }>(
      B,
      `select members from my_diaries() where id='${diary}'`,
    );
    expect(row!.members.map((m) => m.user_id)).toEqual([B, A]);
    expect(row!.members[0]!.joined_date).toBeTruthy();
  });
});

describe('[B3][B4][E2] 공유 — 5단계', () => {
  const C = '33333333-3333-3333-3333-333333333333';
  let diary = '';
  let code = '';
  beforeAll(async () => {
    await db.exec(`insert into auth.users values ('${C}')`);
    await as(C, completeProfile('공주C', 'Asia/Seoul'));
    const [d] = await as<{ id: string; invite_code: string }>(A, `select id, invite_code from diaries where is_shared and late_window_days = 7`);
    diary = d!.id;
    code = d!.invite_code;
  });

  it('없는 코드는 code_invalid, 10회째 60초 잠금(T18)', async () => {
    for (let i = 1; i <= 9; i++) {
      const [r] = await as<{ f: { status: string } }>(C, `select find_diary_by_code('ZZZZZ${i}') as f`);
      expect(r!.f.status).toBe('code_invalid');
    }
    const [tenth] = await as<{ f: { status: string; locked_seconds: number } }>(C, `select find_diary_by_code('ZZZZZZ') as f`);
    expect(tenth!.f.status).toBe('code_locked');
    expect(tenth!.f.locked_seconds).toBeGreaterThan(50);
    const [still] = await as<{ f: { status: string } }>(C, `select find_diary_by_code('${code}') as f`);
    expect(still!.f.status).toBe('code_locked');
    await db.exec(`update code_failures set locked_until = now() - interval '1 second' where user_id = '${C}'`);
  });

  it('맞는 코드: 소문자도 미리보기, 요청 → 대기 중, 중복 요청 불가', async () => {
    const [r] = await as<{ f: Record<string, unknown> }>(C, `select find_diary_by_code('${code.toLowerCase()}') as f`);
    expect(r!.f).toMatchObject({ status: 'ok', diary_id: diary, owner_nickname: '공주A', member_count: 2 });
    await as(C, `select request_join('${code}')`);
    const [again] = await as<{ f: { status: string } }>(C, `select find_diary_by_code('${code}') as f`);
    expect(again!.f.status).toBe('request_pending');
    await expect(as(C, `select request_join('${code}')`)).rejects.toThrow('request_pending');
    expect(await as(C, `select name, status from my_join_requests()`)).toEqual([{ name: '우리 일기장', status: 'pending' }]);
  });

  it('멤버가 아니라 일기장 본문은 못 읽고, 주인만 요청 목록을 본다', async () => {
    expect(await as(C, `select count(*)::int as n from diaries where id='${diary}'`)).toEqual([{ n: 0 }]);
    expect((await as(A, `select nickname from diary_join_requests('${diary}')`))).toEqual([{ nickname: '공주C' }]);
    await expect(as(B, `select * from diary_join_requests('${diary}')`)).rejects.toThrow('not_member');
    const [cnt] = await as<{ pending_requests: number }>(A, `select pending_requests from my_diaries() where id='${diary}'`);
    expect(cnt!.pending_requests).toBe(1);
  });

  it('거절 → 24시간 재요청 불가, 다시 승인 흐름', async () => {
    const [req] = await as<{ id: string }>(A, `select id from diary_join_requests('${diary}')`);
    await as(A, `select decide_request('${req!.id}', false)`);
    await expect(as(A, `select decide_request('${req!.id}', true)`)).rejects.toThrow('request_closed');
    const [cool] = await as<{ f: { status: string } }>(C, `select find_diary_by_code('${code}') as f`);
    expect(cool!.f.status).toBe('reject_cooldown');
    await db.exec(`update join_requests set decided_at = now() - interval '25 hours' where id = '${req!.id}'`);
    await as(C, `select request_join('${code}')`);
    const [req2] = await as<{ id: string }>(A, `select id from diary_join_requests('${diary}')`);
    await as(A, `select decide_request('${req2!.id}', true)`);
    const [m] = await as<{ role: string; joined_date: string }>(C, `select role, joined_date from diary_members where diary_id='${diary}' and user_id='${C}'`);
    expect(m!.role).toBe('member');
    const [already] = await as<{ f: { status: string } }>(C, `select find_diary_by_code('${code}') as f`);
    expect(already!.f.status).toBe('already_member');
  });

  it('취소는 요청자만, 대기 중일 때만', async () => {
    const D = '44444444-4444-4444-4444-444444444444';
    await db.exec(`insert into auth.users values ('${D}')`);
    await as(D, completeProfile('공주D', 'Asia/Seoul'));
    const [r] = await as<{ id: string }>(D, `select request_join('${code}') as id`);
    await expect(as(C, `select cancel_request('${r!.id}')`)).rejects.toThrow('request_closed');
    await as(D, `select cancel_request('${r!.id}')`);
    await expect(as(D, `select cancel_request('${r!.id}')`)).rejects.toThrow('request_closed');
  });

  it('T19 10명이면 승인 불가(diary_full)', async () => {
    const E = '55555555-5555-5555-5555-555555555555';
    await db.exec(`insert into auth.users values ('${E}')`);
    await as(E, completeProfile('공주E', 'Asia/Seoul'));
    const [r] = await as<{ id: string }>(E, `select request_join('${code}') as id`);
    await db.exec(`update diaries set max_members = 3 where id='${diary}'`);
    await expect(as(A, `select decide_request('${r!.id}', true)`)).rejects.toThrow('diary_full');
    const [f] = await as<{ f: { status: string } }>(E, `select find_diary_by_code('${code}') as f`);
    expect(f!.f.status).toBe('request_pending');
    await db.exec(`update diaries set max_members = 10 where id='${diary}'`);
  });

  it('내보내기: 그 사람 일기·열림 기록 삭제, 이전 멤버로 표시', async () => {
    await as(
      C,
      `select save_entry('00000000-0000-4000-8000-0000000000c1'::uuid, '${diary}'::uuid, public.user_today('${C}'), 'happy', 'C가 쓴 일기예요', array['${diary}/00000000-0000-4000-8000-0000000000c1/1.jpg'], public.user_today('${C}'))`,
    );
    await expect(as(B, `select remove_member('${diary}', '${C}')`)).rejects.toThrow('not_member');
    await expect(as(A, `select remove_member('${diary}', '${A}')`)).rejects.toThrow('not_member');
    const [r] = await as<{ photos: string[] }>(A, `select remove_member('${diary}', '${C}') as photos`);
    expect(r!.photos).toEqual([`${diary}/00000000-0000-4000-8000-0000000000c1/1.jpg`]);
    expect(await db.query(`select count(*)::int as n from entries where author_id='${C}' and diary_id='${diary}'`).then((x) => x.rows)).toEqual([{ n: 0 }]);
    expect(await db.query(`select count(*)::int as n from entry_unlocks where user_id='${C}' and diary_id='${diary}'`).then((x) => x.rows)).toEqual([{ n: 0 }]);
    await as(C, `select request_join('${code}')`);
    const reqs = await as<{ nickname: string; former_member: boolean }>(A, `select nickname, former_member from diary_join_requests('${diary}') order by nickname`);
    expect(reqs).toContainEqual({ nickname: '공주C', former_member: true });
  });
});

describe('열람 규칙 — 6단계 (T1~T8, T13)', () => {
  const S = '66666666-6666-6666-6666-666666666666'; // 서울
  const L = '77777777-7777-7777-7777-777777777777'; // LA
  const N = '88888888-8888-8888-8888-888888888888'; // 새로 참여
  let diary = '';
  const tS = `public.user_today('${S}')`;
  const tL = `public.user_today('${L}')`;
  const eid = (n: number) => `'00000000-0000-4000-8000-0000000006${String(n).padStart(2, '0')}'::uuid`;
  const write = (uid: string, n: number, date: string, today: string) =>
    as(uid, `select save_entry(${eid(n)}, '${diary}'::uuid, ${date}, 'happy', '열람 규칙 테스트 일기', '{}'::text[], ${today})`);
  const canSee = async (uid: string, n: number) =>
    (await as<{ n: number }>(uid, `select count(*)::int as n from entries where id=${eid(n)}`))[0]!.n === 1;

  beforeAll(async () => {
    await db.exec(`insert into auth.users values ('${S}'), ('${L}'), ('${N}')`);
    await as(S, completeProfile('서울공주', 'Asia/Seoul'));
    await as(L, completeProfile('엘에이공주', 'America/Los_Angeles'));
    await as(N, completeProfile('새공주', 'Asia/Seoul'));
    const [d] = await as<{ id: string }>(S, `select create_diary('열람 규칙', 'cover_2', true, 3::smallint) as id`);
    diary = d!.id;
    await db.exec(`update diaries set created_date = ${tS} - 40 where id='${diary}'`);
    await db.exec(`update diary_members set joined_date = ${tS} - 40 where diary_id='${diary}'`);
    await db.exec(`insert into diary_members (diary_id, user_id, role, joined_date) values ('${diary}', '${L}', 'member', ${tL} - 40)`);
  });

  it('T1 내가 쓰기 전 남의 오늘 일기는 잠김(본문·사진 모두)', async () => {
    await write(L, 1, tL, tL);
    expect(await canSee(S, 1)).toBe(false);
    expect(await as(S, `select can_view_entry(${eid(1)}) as ok`)).toEqual([{ ok: false }]);
  });

  it('T13 각자 현지 날짜: 서울 S가 자기 오늘을 쓰면, LA의 같은 날짜 일기만 열린다', async () => {
    await write(S, 2, tS, tS);
    const [same] = await as<{ same: boolean }>(S, `select ${tS} = ${tL} as same`);
    expect(await canSee(S, 1)).toBe(same!.same);
  });

  it('T2 같은 날짜를 쓰면 열림', async () => {
    await write(S, 3, tL, tS).catch(() => undefined); // 이미 같은 날짜면 entry_exists
    expect(await canSee(S, 1)).toBe(true);
    expect(await as(S, `select entry_status(${eid(1)}) ->> 'status' as s`)).toEqual([{ s: 'viewable' }]);
  });

  it('T3 내 일기를 지워도 열림 유지', async () => {
    await as(S, `delete from entries where author_id='${S}' and diary_id='${diary}'`);
    expect(await canSee(S, 1)).toBe(true);
  });

  it('T4 기간 안 늦은 일기 → 그날 열림 / T5 기간 밖 날짜는 이미 자동 공개', async () => {
    await write(L, 4, `${tL} - 2`, tL);
    await write(L, 5, `${tL} - 4`, tL).catch(() => undefined); // L도 기간 밖이면 못 씀
    await db.exec(`insert into entries (id, diary_id, author_id, entry_date, emotion, content) values (${eid(6)}, '${diary}', '${L}', ${tS} - 5, 'calm', '오래된 일기')`);
    expect(await canSee(S, 4)).toBe(false);
    await write(S, 7, `${tS} - 2`, tS);
    const [same] = await as<{ same: boolean }>(S, `select ${tS} = ${tL} as same`);
    if (same!.same) expect(await canSee(S, 4)).toBe(true);
    expect(await canSee(S, 6)).toBe(true); // 5일 전 > 기간 3일 → 자동 공개
    await expect(write(S, 8, `${tS} - 4`, tS)).rejects.toThrow('date_out_of_range');
  });

  it('T6 기간 7일 → 1일: 2일 전보다 오래된 일기 즉시 공개', async () => {
    await as(S, `select set_late_window('${diary}', 7::smallint)`);
    // 서울·LA 날짜가 다른 시간대에는 T4의 L 일기(tL - 2)가 tS - 3과 같은 날이라 먼저 비운다(하루 1편 제약)
    await db.exec(`delete from entries where diary_id='${diary}' and author_id='${L}' and entry_date = ${tS} - 3`);
    await db.exec(`insert into entries (id, diary_id, author_id, entry_date, emotion, content) values (${eid(9)}, '${diary}', '${L}', ${tS} - 3, 'calm', '사흘 전 일기')`);
    // 3→7로 늘릴 때 열림 기록이 생기는 건 4일 전까지라, 3일 전은 아직 잠김
    expect(await canSee(S, 9)).toBe(false);
    await as(S, `select set_late_window('${diary}', 1::smallint)`);
    expect(await canSee(S, 9)).toBe(true);
  });

  it('T7 기간 1일 → 7일: 이미 공개된 날이 다시 잠기지 않음', async () => {
    await as(S, `select set_late_window('${diary}', 7::smallint)`);
    expect(await canSee(S, 9)).toBe(true);
    expect(await canSee(S, 6)).toBe(true);
  });

  it('T8 오늘 새로 참여: 어제까지는 열림, 오늘은 잠김', async () => {
    await db.exec(`insert into diary_members (diary_id, user_id, role, joined_date) values ('${diary}', '${N}', 'member', public.user_today('${N}'))`);
    await db.exec(`insert into entries (id, diary_id, author_id, entry_date, emotion, content) values (${eid(10)}, '${diary}', '${L}', public.user_today('${N}'), 'love', 'N이 참여한 날의 L 일기')
                   on conflict do nothing`);
    expect(await canSee(N, 9)).toBe(true);
    expect(await canSee(N, 6)).toBe(true);
    const [todayRow] = await as<{ n: number }>(N, `select count(*)::int as n from entries where diary_id='${diary}' and entry_date = public.user_today('${N}') and author_id <> '${N}'`);
    expect(todayRow!.n).toBe(0);
  });

  it('멤버가 아니면 아무것도 못 봄, 사진도 같은 판정', async () => {
    expect(await canSee(A, 1)).toBe(false);
    const path = `${diary}/00000000-0000-4000-8000-000000000601/1.jpg`;
    await db.exec(`insert into storage.objects (bucket_id, name, owner_id) values ('entry-photos', '${path}', '${L}')`);
    expect(await as(S, `select count(*)::int as n from storage.objects where name='${path}'`)).toEqual([{ n: 1 }]);
    expect(await as(A, `select count(*)::int as n from storage.objects where name='${path}'`)).toEqual([{ n: 0 }]);
    expect(await as(A, `select entry_status(${eid(1)}) ->> 'status' as s`)).toEqual([{ s: 'missing' }]);
  });
});

describe('[D2] 댓글·리액션 — 7단계', () => {
  const S = '66666666-6666-6666-6666-666666666666';
  const L = '77777777-7777-7777-7777-777777777777';
  const N = '88888888-8888-8888-8888-888888888888';
  const open = `'00000000-0000-4000-8000-000000000601'::uuid`; // L의 오늘 일기(S에게 열림)
  const locked = `'00000000-0000-4000-8000-000000000610'::uuid`; // N에게 잠긴 일기

  it('열린 일기에만 댓글, 5초 안에 두 번은 rate_limited', async () => {
    const [c] = await as<{ content: string }>(S, `select content from add_comment(${open}, '  첫 댓글이에요  ')`);
    expect(c!.content).toBe('첫 댓글이에요');
    await expect(as(S, `select add_comment(${open}, '도배')`)).rejects.toThrow('rate_limited');
    await expect(as(N, `select add_comment(${locked}, '잠긴 일기에 댓글')`)).rejects.toThrow('entry_not_found');
    await expect(as(N, `select add_comment(${open}, '   ')`)).rejects.toThrow(/too_short|entry_not_found/);
    await expect(as(S, `insert into comments (entry_id, author_id, content) values (${open}, '${S}', '직접')`)).rejects.toThrow(/permission denied/);
  });

  it('리액션 1인 1개: 추가 → 교체 → 취소', async () => {
    await as(S, `select set_reaction(${open}, 'heart')`);
    await as(S, `select set_reaction(${open}, 'crown')`);
    expect(await as(L, `select user_id, reaction from reactions where entry_id=${open}`)).toEqual([{ user_id: S, reaction: 'crown' }]);
    await as(L, `select set_reaction(${open}, 'hug')`); // 내 일기에 내 리액션 허용
    await as(S, `select set_reaction(${open}, null)`);
    expect(await as(L, `select user_id from reactions where entry_id=${open}`)).toEqual([{ user_id: L }]);
    await expect(as(N, `select set_reaction(${locked}, 'heart')`)).rejects.toThrow('entry_not_found');
  });

  it('잠긴 일기의 댓글·리액션은 안 보이고, 메타에 수가 붙는다', async () => {
    expect(await as(A, `select count(*)::int as n from comments where entry_id=${open}`)).toEqual([{ n: 0 }]);
    const [d] = await as<{ diary_id: string; entry_date: string }>(S, `select diary_id, entry_date::text from entries where id=${open}`);
    const rows = await as<{ entry_id: string; reaction_count: number; comment_count: number }>(
      S,
      `select entry_id, reaction_count, comment_count from diary_entries_meta('${d!.diary_id}', '${d!.entry_date}', '${d!.entry_date}') where entry_id = ${open}`,
    );
    expect(rows).toEqual([{ entry_id: '00000000-0000-4000-8000-000000000601', reaction_count: 1, comment_count: 1 }]);
  });

  it('댓글 삭제: 댓글 작성자 또는 일기 작성자만', async () => {
    await db.exec(`update comments set created_at = now() - interval '1 minute'`);
    const [c2] = await as<{ id: string }>(N, `select id from add_comment(${open}, 'N의 댓글')`).catch(() => [{ id: '' }]);
    if (c2!.id) {
      expect(await as(S, `delete from comments where id='${c2!.id}' returning id`)).toEqual([]);
      expect((await as(L, `delete from comments where id='${c2!.id}' returning id`)).length).toBe(1);
    }
    const [mine] = await as<{ id: string }>(S, `select id from comments where author_id='${S}' limit 1`);
    expect((await as(S, `delete from comments where id='${mine!.id}' returning id`)).length).toBe(1);
  });
});

describe('[F1][G3] 알림·푸시·리마인드 — 8단계 (T24)', () => {
  const P = '99999999-9999-4999-8999-000000000001'; // 주인(서울)
  const Q = '99999999-9999-4999-8999-000000000002'; // 멤버(서울)
  const R = '99999999-9999-4999-8999-000000000003'; // 참여 요청
  const eid = (n: number) => `'00000000-0000-4000-8000-0000000008${String(n).padStart(2, '0')}'::uuid`;
  let diary = '';
  let code = '';
  type Noti = { type: string; actor_count: number; snapshot: Record<string, unknown>; read_at: string | null };
  const notis = (uid: string) =>
    as<Noti>(uid, `select type, actor_count, snapshot, read_at from notifications order by created_at desc, type`);

  beforeAll(async () => {
    await db.exec(`insert into auth.users values ('${P}'), ('${Q}'), ('${R}')`);
    for (const [u, n] of [[P, '공주P'], [Q, '공주Q'], [R, '공주R']] as const) await as(u, completeProfile(n, 'Asia/Seoul'));
    const [d] = await as<{ id: string }>(P, `select create_diary('알림 일기장', 'cover_4', true, 3::smallint) as id`);
    diary = d!.id;
    const [c] = await as<{ invite_code: string }>(P, `select invite_code from diaries where id='${diary}'`);
    code = c!.invite_code;
  });

  it('참여 요청 → 주인에게 join_requested, 승인 → 요청자 join_approved', async () => {
    await as(Q, `select request_join('${code}')`);
    const [n] = await notis(P);
    expect(n).toMatchObject({ type: 'join_requested', snapshot: { nickname: '공주Q', diary_name: '알림 일기장' } });
    const [req] = await as<{ request_id: string; request_status: string }>(P, `select request_id, request_status from my_notifications() limit 1`);
    expect(req!.request_status).toBe('pending');
    await as(P, `select decide_request('${req!.request_id}', true)`);
    expect((await notis(Q)).map((x) => x.type)).toEqual(['join_approved']);
    const [after] = await as<{ request_status: string }>(P, `select request_status from my_notifications() limit 1`);
    expect(after!.request_status).toBe('approved');
  });

  it('다른 사람이 승인되면 기존 멤버에게 member_joined(주인 제외), 거절은 join_rejected', async () => {
    await as(R, `select request_join('${code}')`);
    const [req] = await as<{ id: string }>(P, `select id from diary_join_requests('${diary}')`);
    await as(P, `select decide_request('${req!.id}', false)`);
    expect((await notis(R)).map((x) => x.type)).toEqual(['join_rejected']);
    await db.exec(`update join_requests set decided_at = now() - interval '2 days' where user_id='${R}'`);
    await as(R, `select request_join('${code}')`);
    const [req2] = await as<{ id: string }>(P, `select id from diary_join_requests('${diary}')`);
    await as(P, `select decide_request('${req2!.id}', true)`);
    expect((await notis(Q)).map((x) => x.type)).toContain('member_joined');
    expect((await notis(P)).map((x) => x.type)).not.toContain('member_joined');
  });

  it('일기를 쓰면 다른 멤버에게 entry_created(수정은 알리지 않음)', async () => {
    const save = `select save_entry(${eid(1)}, '${diary}'::uuid, public.user_today('${P}'), 'happy', '알림 테스트 일기', '{}'::text[], public.user_today('${P}'))`;
    await as(P, save);
    await as(P, save.replace('알림 테스트 일기', '고친 알림 테스트 일기'));
    for (const u of [Q, R]) {
      expect((await notis(u)).filter((x) => x.type === 'entry_created')).toHaveLength(1);
    }
    expect((await notis(P)).filter((x) => x.type === 'entry_created')).toHaveLength(0);
  });

  it('댓글: 일기 작성자 + 댓글 단 멤버(본인 제외)', async () => {
    // Q, R은 오늘 일기를 써야 P의 일기를 볼 수 있다
    for (const [u, n] of [[Q, 2], [R, 3]] as const) {
      await as(u, `select save_entry(${eid(n)}, '${diary}'::uuid, public.user_today('${u}'), 'calm', '나도 오늘 썼어요', '{}'::text[], public.user_today('${u}'))`);
    }
    await as(Q, `select add_comment(${eid(1)}, '첫 댓글이에요')`);
    await as(R, `select add_comment(${eid(1)}, '두 번째 댓글')`);
    const pc = (await notis(P)).filter((x) => x.type === 'comment_created');
    expect(pc.map((x) => x.snapshot.excerpt)).toEqual(['두 번째 댓글', '첫 댓글이에요']);
    expect((await notis(Q)).filter((x) => x.type === 'comment_created')).toHaveLength(1);
    expect((await notis(R)).filter((x) => x.type === 'comment_created')).toHaveLength(0);
  });

  it('리액션: 안 읽은 알림은 하나로 묶고, 교체·내 반응은 알리지 않음', async () => {
    await as(Q, `select set_reaction(${eid(1)}, 'heart')`);
    await as(Q, `select set_reaction(${eid(1)}, 'crown')`); // 교체
    await as(P, `select set_reaction(${eid(1)}, 'hug')`); // 내 일기에 내 반응
    await as(R, `select set_reaction(${eid(1)}, 'wow')`);
    await as(Q, `select set_reaction(${eid(1)}, null)`);
    await as(Q, `select set_reaction(${eid(1)}, 'heart')`); // 취소 후 다시 — 같은 사람은 한 번만 센다
    const rx = (await notis(P)).filter((x) => x.type === 'reaction_created');
    expect(rx).toHaveLength(1);
    expect(rx[0]).toMatchObject({ actor_count: 2, snapshot: { nickname: '공주Q' } });
    await as(P, `update notifications set read_at = now() where type = 'reaction_created'`);
    await as(R, `select set_reaction(${eid(1)}, 'laugh')`); // 교체 — 새 알림 없음
    await as(R, `select set_reaction(${eid(1)}, null)`);
    await as(R, `select set_reaction(${eid(1)}, 'laugh')`);
    expect((await notis(P)).filter((x) => x.type === 'reaction_created')).toHaveLength(2);
  });

  it('알림은 본인만 읽고 read_at만 바꾼다, 모두 읽음', async () => {
    expect(await as(Q, `select count(*)::int as n from notifications where user_id='${P}'`)).toEqual([{ n: 0 }]);
    await expect(as(P, `update notifications set type='x'`)).rejects.toThrow(/permission denied/);
    await expect(as(P, `insert into notifications (user_id, type) values ('${P}', 'entry_created')`)).rejects.toThrow(/permission denied/);
    await as(P, `select mark_all_read()`);
    expect(await as(P, `select count(*)::int as n from notifications where read_at is null`)).toEqual([{ n: 0 }]);
  });

  it('push_job: 토큰·종류별 스위치·일기장 알림 끄기·푸시 없는 종류', async () => {
    const latest = (uid: string, type: string) =>
      `(select id from notifications where user_id='${uid}' and type='${type}' order by created_at desc limit 1)`;
    const job = async (uid: string, type: string) => {
      const {
        rows: [r],
      } = await db.query<{ j: Record<string, unknown> | null }>(`select push_job(${latest(uid, type)}) as j`);
      return r!.j;
    };
    expect(await job(Q, 'entry_created')).toBeNull(); // 토큰 없음
    await as(Q, `select register_push_token('ExponentPushToken[q]', 'ios')`);
    const j = await job(Q, 'entry_created');
    expect(j).toMatchObject({
      tokens: ['ExponentPushToken[q]'],
      type: 'entry_created',
      data: { type: 'entry_created', diary_id: diary, entry_id: '00000000-0000-4000-8000-000000000803' }, // 가장 최근: R의 일기
    });
    expect(typeof j!.badge).toBe('number');
    expect(await job(Q, 'member_joined')).toBeNull();
    await as(Q, `update user_settings set push_entry = false`);
    expect(await job(Q, 'entry_created')).toBeNull();
    expect(await job(Q, 'comment_created')).not.toBeNull();
    await as(Q, `update diary_members set muted = true where diary_id='${diary}' and user_id='${Q}'`);
    expect(await job(Q, 'comment_created')).toBeNull();
    await as(Q, `update diary_members set muted = false where diary_id='${diary}' and user_id='${Q}'`);
    await as(Q, `update user_settings set push_entry = true`);
    await expect(as(Q, `update user_settings set reminder_sent_on = null`)).rejects.toThrow(/permission denied/);
  });

  it('토큰은 같은 기기에서 계정이 바뀌면 새 계정으로 옮긴다', async () => {
    await as(R, `select register_push_token('ExponentPushToken[q]', 'ios')`);
    expect(await as(Q, `select count(*)::int as n from push_tokens`)).toEqual([{ n: 0 }]);
    await as(Q, `select register_push_token('ExponentPushToken[q]', 'ios')`);
    await as(R, `select register_push_token('ExponentPushToken[r]', 'android')`);
  });

  it('T24 리마인드: 시각 30분 창, 오늘 안 쓴 함께 쓰기 일기장이 있을 때 하루 1회', async () => {
    const at = (hhmm: string) => `((public.user_today('${Q}') + time '${hhmm}') at time zone 'Asia/Seoul')`;
    const jobs = async (hhmm: string) => {
      const {
        rows: [r],
      } = await db.query<{ j: Array<{ tokens: string[]; snapshot: { count: number } }> }>(
        `select reminder_jobs(${at(hhmm)}) as j`,
      );
      return r!.j;
    };
    await db.exec(`update user_settings set reminder_sent_on = null`);
    // Q·R은 오늘 썼으므로 대상 아님
    expect(await jobs('21:00')).toEqual([]);
    await db.exec(`delete from entries where id = ${eid(2)}`); // Q의 오늘 일기 삭제 → 안 쓴 상태
    expect(await jobs('20:59')).toEqual([]);
    const sent = await jobs('21:10');
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ tokens: ['ExponentPushToken[q]'], snapshot: { count: 2 } }); // P·R이 씀
    expect(await jobs('21:20')).toEqual([]); // 오늘 이미 보냄
    await db.exec(`update user_settings set reminder_sent_on = null where user_id='${Q}'`);
    expect(await jobs('21:30')).toEqual([]); // 창 밖
    await as(Q, `update diary_members set muted = true where diary_id='${diary}' and user_id='${Q}'`);
    expect(await jobs('21:05')).toEqual([]); // 뮤트한 일기장은 제외
    await as(Q, `update diary_members set muted = false where diary_id='${diary}' and user_id='${Q}'`);
    await as(Q, `update user_settings set reminder_on = false`);
    expect(await jobs('21:05')).toEqual([]);
    await as(Q, `update user_settings set reminder_on = true, reminder_time = '23:30'`);
    expect(await jobs('23:45')).toHaveLength(1); // 자정 직전 창
    await expect(as(Q, `update user_settings set reminder_time = '21:15'`)).rejects.toThrow(/reminder_time_half_hour/);
  });

  it('내보내기 → member_removed, 대상이 사라진 알림은 gone', async () => {
    await as(P, `select remove_member('${diary}', '${R}')`);
    const rows = await as<{ type: string; gone: boolean }>(R, `select type, gone from my_notifications()`);
    expect(rows[0]).toEqual({ type: 'member_removed', gone: false });
    expect(rows.filter((r) => r.type === 'entry_created').every((r) => r.gone)).toBe(true);
    await as(P, `delete from entries where id = ${eid(1)}`);
    const q = await as<{ type: string; gone: boolean }>(Q, `select type, gone from my_notifications() where type = 'entry_created'`);
    expect(q.every((r) => r.gone)).toBe(true);
  });

  it('post_push: pg_net으로 send_push를 부르고, 발송이 실패해도 일기 저장은 되돌리지 않는다', async () => {
    const setHttpPost = (body: string) =>
      db.exec(`create or replace function net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds int)
        returns bigint language plpgsql as $f$ begin ${body} end $f$`);
    await db.exec(`
      create schema net; create schema vault;
      create table vault.decrypted_secrets (name text, decrypted_secret text);
      insert into vault.decrypted_secrets values ('push_function_url', 'https://example.test/send_push'), ('push_secret', 's3cret');
      create table net.calls (url text, body jsonb, headers jsonb);`);
    try {
      const save = `select save_entry(${eid(4)}, '${diary}'::uuid, public.user_today('${Q}'), 'calm', '푸시 확인 일기', '{}'::text[], public.user_today('${Q}'))`;
      await as(P, `select register_push_token('ExponentPushToken[p]', 'ios')`);
      await setHttpPost(`insert into net.calls values (url, body, headers); return 1;`);
      await as(Q, save);
      const { rows } = await db.query<{ url: string; body: { jobs: unknown[] }; headers: Record<string, string> }>(`select * from net.calls`);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        url: 'https://example.test/send_push',
        headers: { 'x-push-secret': 's3cret' },
        body: { jobs: [{ type: 'entry_created', tokens: ['ExponentPushToken[p]'] }] },
      });

      await db.exec(`delete from entries where id = ${eid(4)}`);
      await setHttpPost(`raise exception 'net down';`);
      await as(Q, save);
      expect(await as(Q, `select count(*)::int as n from entries where id = ${eid(4)}`)).toEqual([{ n: 1 }]);
    } finally {
      await db.exec(`drop schema net cascade; drop schema vault cascade;`);
    }
  });

  it('30일 지난 알림 정리', async () => {
    await db.exec(`update notifications set created_at = now() - interval '31 days' where user_id='${R}'`);
    await db.exec(`select purge_daily()`);
    expect(await as(R, `select count(*)::int as n from notifications`)).toEqual([{ n: 0 }]);
  });
});

describe('[E1][E3][G4] 탈퇴·위임·계정 삭제 — 9단계 (T9, T10, T22, T25)', () => {
  const u = (n: number) => `aaaaaaaa-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`;
  const [O, M, K] = [u(1), u(2), u(3)]; // 주인, 멤버, 멤버
  let seq = 0;
  let code = '';
  let diary = '';
  const count = async (sql: string) => (await db.query<{ n: number }>(`select count(*)::int as n from ${sql}`)).rows[0]!.n;
  const types = async (uid: string) => (await as<{ type: string }>(uid, `select type from my_notifications()`)).map((x) => x.type);
  const write = async (uid: string, d: string, photo = false) => {
    const id = `00000000-0000-4000-8000-0000000009${String(++seq).padStart(2, '0')}`;
    const today = `public.user_today('${uid}')`;
    const paths = photo ? `array['${d}/${id}/1.jpg']` : `'{}'::text[]`;
    await as(uid, `select save_entry('${id}'::uuid, '${d}'::uuid, ${today}, 'happy', '탈퇴 테스트 일기', ${paths}, ${today})`);
    return id;
  };
  const join = async (uid: string) => {
    await as(uid, `select request_join('${code}')`);
    const [r] = await db.query<{ id: string }>(`select id from join_requests where user_id='${uid}' and status='pending'`).then((x) => x.rows);
    const [o] = await db.query<{ owner_id: string }>(`select owner_id from diaries where id='${diary}'`).then((x) => x.rows);
    await as(o!.owner_id, `select decide_request('${r!.id}', true)`);
  };
  const newDiary = async (owner: string, members: string[]) => {
    const [d] = await as<{ id: string }>(owner, `select create_diary('나가기 일기장', 'cover_2', true, 3::smallint) as id`);
    diary = d!.id;
    code = (await as<{ invite_code: string }>(owner, `select invite_code from diaries where id='${diary}'`))[0]!.invite_code;
    for (const m of members) await join(m);
    return diary;
  };

  beforeAll(async () => {
    for (const [i, id] of [O, M, K].entries()) {
      await db.exec(`insert into auth.users values ('${id}')`);
      await as(id, completeProfile(`탈퇴${i}`, 'Asia/Seoul'));
    }
  });

  it('T9 멤버 나가기: 그 사람의 일기·댓글·반응·열림 기록만 지우고 남은 멤버에게 member_left', async () => {
    const d = await newDiary(O, [M, K]);
    const eo = await write(O, d);
    const em = await write(M, d, true);
    await write(K, d);
    await as(M, `select add_comment('${eo}', '내 댓글')`);
    await as(K, `select add_comment('${eo}', '남는 댓글')`);
    await as(M, `select set_reaction('${eo}', 'heart')`);
    expect((await as<{ s: unknown }>(M, `select leave_summary('${d}') as s`))[0]!.s).toEqual({ entries: 1, comments: 1, photos: [`${d}/${em}/1.jpg`] });

    const [r] = await as<{ p: string[] }>(M, `select leave_diary('${d}') as p`);
    expect(r!.p).toEqual([`${d}/${em}/1.jpg`]);
    expect(await count(`entries where diary_id='${d}'`)).toBe(2);
    expect(await count(`comments where entry_id='${eo}'`)).toBe(1);
    expect(await count(`reactions where entry_id='${eo}'`)).toBe(0);
    expect(await count(`entry_unlocks where diary_id='${d}' and user_id='${M}'`)).toBe(0);
    for (const x of [O, K]) expect(await types(x)).toContain('member_left');
    await expect(as(M, `select leave_diary('${d}')`)).rejects.toThrow('not_member');
  });

  it('T10 주인은 위임해야 나갈 수 있고, 새 주인에게 권한과 owner_transferred가 간다', async () => {
    const d = await newDiary(O, [M, K]);
    await expect(as(O, `select leave_diary('${d}')`)).rejects.toThrow('owner_choice_required');
    await expect(as(O, `select leave_diary('${d}', '${A}')`)).rejects.toThrow('transfer_target_missing');
    await expect(as(O, `select leave_diary('${d}', '${O}')`)).rejects.toThrow('transfer_target_missing');
    expect(await count(`diary_members where diary_id='${d}'`)).toBe(3); // 실패하면 그대로
    await as(O, `select leave_diary('${d}', '${M}')`);
    expect(await as(M, `select owner_id from diaries where id='${d}'`)).toEqual([{ owner_id: M }]);
    expect(await as(M, `select role from diary_members where diary_id='${d}' and user_id='${M}'`)).toEqual([{ role: 'owner' }]);
    expect(await types(M)).toContain('owner_transferred');
    await as(M, `select regenerate_invite_code('${d}')`);
  });

  it('내보내기: 당사자 member_removed, 남은 멤버 member_left, 내보낸 주인에게는 없음', async () => {
    const d = await newDiary(O, [M, K]);
    await db.exec(`delete from notifications`);
    await as(O, `select remove_member('${d}', '${M}')`);
    expect(await types(M)).toEqual(['member_removed']);
    expect(await types(K)).toEqual(['member_left']);
    expect(await types(O)).toEqual([]);
  });

  it('일기장 삭제: 주인만, 모든 멤버에게 diary_deleted', async () => {
    const d = await newDiary(O, [M]);
    const e = await write(M, d, true);
    await expect(as(M, `select delete_diary('${d}')`)).rejects.toThrow('not_member');
    const [r] = await as<{ p: string[] }>(O, `select delete_diary('${d}') as p`);
    expect(r!.p).toEqual([`${d}/${e}/1.jpg`]);
    expect(await count(`diaries where id='${d}'`)).toBe(0);
    const [n] = await as(M, `select type, gone, snapshot->>'diary_name' as name from my_notifications()`);
    expect(n).toEqual({ type: 'diary_deleted', gone: false, name: '나가기 일기장' });
    expect(await types(O)).not.toContain('diary_deleted');
  });

  it('T25 주인 60일 미접속 → 맡기 요청 → 7일 뒤 자동 위임, 이전 주인은 멤버로', async () => {
    const d = await newDiary(O, [M, K]);
    const status = async (uid: string) =>
      (await as<{ s: { can_claim: boolean; claim: null | { id: string; days_left: number; claimant_id: string } } }>(uid, `select owner_claim_status('${d}') as s`))[0]!.s;
    expect((await status(M)).can_claim).toBe(false);
    await expect(as(M, `select request_owner_claim('${d}')`)).rejects.toThrow('request_closed');
    await db.exec(`update profiles set last_seen_at = now() - interval '61 days' where id='${O}'`);
    expect(await status(M)).toEqual({ can_claim: true, claim: null });
    expect((await status(O)).can_claim).toBe(false);
    await as(M, `select request_owner_claim('${d}')`);
    await expect(as(K, `select request_owner_claim('${d}')`)).rejects.toThrow('request_pending');
    expect(await status(K)).toMatchObject({ can_claim: false, claim: { claimant_id: M, days_left: 7 } });
    expect(await types(O)).toContain('owner_claim_requested');

    // 거절
    const first = (await status(O)).claim!.id;
    await expect(as(M, `select decide_owner_claim('${first}', true)`)).rejects.toThrow('not_member');
    await as(O, `select decide_owner_claim('${first}', false)`);
    expect(await types(M)).toContain('owner_claim_rejected');
    await expect(as(O, `select decide_owner_claim('${first}', true)`)).rejects.toThrow('request_closed');

    // 요청자가 나가면 만료
    await as(K, `select request_owner_claim('${d}')`);
    await as(K, `select leave_diary('${d}')`);
    expect((await status(M)).claim).toBeNull();

    // 7일 경과
    await as(M, `select request_owner_claim('${d}')`);
    await db.exec(`select process_owner_claims()`);
    expect(await count(`diaries where id='${d}' and owner_id='${O}'`)).toBe(1);
    await db.exec(`update owner_claims set created_at = now() - interval '7 days' where status='pending'`);
    await db.exec(`select process_owner_claims()`);
    expect(await count(`diaries where id='${d}' and owner_id='${M}'`)).toBe(1);
    expect(await count(`diary_members where diary_id='${d}' and user_id='${O}' and role='member'`)).toBe(1);
    expect(await count(`owner_claims where diary_id='${d}' and status='approved'`)).toBe(1);
  });

  it('T22 계정 삭제: 주인 일기장은 선택해야 하고, 실패하면 전부 그대로, 성공하면 모든 데이터 제거', async () => {
    const keep = await newDiary(O, [M]);
    const eo = await write(O, keep, true);
    const em = await write(M, keep);
    await as(O, `select add_comment('${em}', '지워질 댓글')`);
    await as(O, `select set_reaction('${em}', 'hug')`);
    const drop = await newDiary(O, [M]);
    // O가 주인이고 다른 멤버가 있는 일기장은 앞 테스트에서 남은 것까지 모두 골라야 한다
    const { rows } = await db.query<{ id: string }>(
      `select d.id from diaries d where owner_id='${O}' and exists (select 1 from diary_members m where m.diary_id=d.id and m.user_id<>'${O}')`,
    );
    const choices: Record<string, string | null> = Object.fromEntries(rows.map((x) => [x.id, null]));
    choices[keep] = M;
    const del = (c: object) => as<{ p: string[] }>(O, `select delete_account('${JSON.stringify(c)}'::jsonb) as p`);

    const { [drop]: _omit, ...missing } = choices;
    await expect(del(missing)).rejects.toThrow('owner_choice_required');
    await expect(del({ ...choices, [keep]: A })).rejects.toThrow('transfer_target_missing');
    expect(await count(`diaries where id in ('${keep}', '${drop}')`)).toBe(2);
    expect(await count(`entries where id='${eo}'`)).toBe(1);

    const [r] = await del(choices);
    expect(r!.p).toContain(`${keep}/${eo}/1.jpg`);
    expect(await count(`auth.users where id='${O}'`)).toBe(0);
    expect(await count(`profiles where id='${O}'`)).toBe(0);
    expect(await count(`diaries where id='${drop}'`)).toBe(0);
    expect(await count(`diaries where id='${keep}' and owner_id='${M}'`)).toBe(1);
    expect(await count(`comments where entry_id='${em}'`)).toBe(0);
    expect(await count(`reactions where entry_id='${em}'`)).toBe(0);
    expect(await count(`entries where id='${em}'`)).toBe(1);
    // 다른 사람 알림에 닉네임·댓글·id 사본이 남지 않는다
    expect(await count(`notifications where snapshot->>'nickname' = '탈퇴0' or snapshot->>'excerpt' = '지워질 댓글' or snapshot::text like '%${O}%'`)).toBe(0);
  });

  it('내부 함수는 앱에서 부를 수 없다', async () => {
    for (const q of [
      `purge_member('${diary}', '${M}', 'left')`, `transfer_owner('${diary}', '${M}')`, `purge_diary('${diary}')`,
      `process_owner_claims()`, `orphan_photos(1)`, `run_purge_photos()`, `purge_anonymous()`,
    ]) {
      await expect(as(K, `select ${q}`)).rejects.toThrow(/permission denied/);
    }
  });

  it('고아 사진 목록(24시간 지난 것만), 프로필 없는 7일 지난 익명 계정 정리', async () => {
    const d = await newDiary(M, []);
    const e = await write(M, d, true);
    await db.exec(`delete from storage.objects;
      insert into storage.objects (bucket_id, name, created_at) values
        ('entry-photos', '${d}/${e}/1.jpg', now() - interval '2 days'),
        ('entry-photos', '${d}/${e}/1_thumb.jpg', now() - interval '2 days'),
        ('entry-photos', '${d}/${e}/2.jpg', now() - interval '2 days'),
        ('entry-photos', '${d}/${u(50)}/1.jpg', now() - interval '1 hour'),
        ('avatars', '${M}.jpg', now() - interval '2 days'),
        ('avatars', '${O}.jpg', now() - interval '2 days')`);
    const { rows } = await db.query<{ path: string }>(`select path from orphan_photos() order by path`);
    expect(rows.map((r) => r.path).sort()).toEqual([`${d}/${e}/2.jpg`, `${O}.jpg`].sort());

    await db.exec(`insert into auth.users values ('${u(60)}', true, now() - interval '8 days'), ('${u(61)}', true, now()), ('${u(62)}', false, now() - interval '8 days');
      update auth.users set created_at = now() - interval '8 days' where id='${M}'; select purge_anonymous()`);
    expect(await count(`auth.users where id in ('${u(60)}', '${u(61)}', '${u(62)}', '${M}')`)).toBe(3);
    expect(await count(`auth.users where id = '${u(60)}'`)).toBe(0);
  });
});

describe('[D2][E2][G4] 신고·차단 — 10단계 (T11, T12, T26, T30)', () => {
  const u = (n: number) => `bbbbbbbb-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`;
  const [O, M, K, X] = [u(1), u(2), u(3), u(4)]; // 주인, 멤버, 멤버, 바깥 사람
  let seq = 0;
  let diary = '';
  let code = '';
  const one = async <T,>(uid: string, sql: string) => (await as<{ v: T }>(uid, sql))[0]!.v;
  const write = async (uid: string, photo = false) => {
    const id = `00000000-0000-4000-8000-0000000010${String(++seq).padStart(2, '0')}`;
    const t = `public.user_today('${uid}')`;
    const paths = photo ? `array['${diary}/${id}/1.jpg']` : `'{}'::text[]`;
    await as(uid, `select save_entry('${id}'::uuid, '${diary}'::uuid, ${t}, 'happy', '차단 테스트 일기', ${paths}, ${t})`);
    return id;
  };
  const comment = async (uid: string, entry: string, text: string) => {
    await db.exec(`update comments set created_at = created_at - interval '10 seconds'`);
    const [c] = await as<{ id: string }>(uid, `select id from add_comment('${entry}', '${text}')`);
    return c!.id;
  };
  const seesEntry = (uid: string, e: string) => one<number>(uid, `select count(*)::int as v from entries where id='${e}'`);
  const meta = (uid: string) =>
    as<{ author_id: string; reaction_count: number; comment_count: number }>(uid,
      `select author_id, reaction_count, comment_count from diary_entries_meta('${diary}', public.user_today('${uid}'), public.user_today('${uid}'))`);
  const mine = async (uid: string) =>
    (await as<{ id: string; member_count: number; today_count: number; members: Array<{ user_id: string }> }>(uid, `select * from my_diaries()`)).find((d) => d.id === diary)!;
  let eO = '', eM = '', eK = '', cM = '', cK = '';

  beforeAll(async () => {
    for (const [i, id] of [O, M, K, X].entries()) {
      await db.exec(`insert into auth.users values ('${id}')`);
      await as(id, completeProfile(`차단${i}`, 'Asia/Seoul'));
    }
    diary = (await as<{ id: string }>(O, `select create_diary('차단 일기장', 'cover_2', true, 3::smallint) as id`))[0]!.id;
    code = await one(O, `select invite_code as v from diaries where id='${diary}'`);
    await db.exec(`insert into diary_members (diary_id, user_id, role, joined_date) values
      ('${diary}', '${M}', 'member', public.user_today('${M}')), ('${diary}', '${K}', 'member', public.user_today('${K}'))`);
    [eO, eM, eK] = [await write(O), await write(M, true), await write(K)];
    await db.exec(`insert into storage.objects (bucket_id, name) values ('entry-photos', '${diary}/${eM}/1.jpg')`);
    cM = await comment(M, eK, 'M의 댓글');
    cK = await comment(K, eO, 'K의 댓글');
    await as(M, `select set_reaction('${eK}', 'heart')`);
    await as(O, `select set_reaction('${eK}', 'crown')`);
    await as(M, `select set_reaction('${eO}', 'heart')`);
    await as(K, `select set_reaction('${eO}', 'heart')`);
  });

  it('T11 차단하면 서로의 일기·사진·댓글·리액션·알림·프로필이 안 보이고, 제3자는 그대로', async () => {
    expect(await seesEntry(O, eM)).toBe(1);
    await as(O, `select block_user('${M}')`);
    await as(O, `select block_user('${M}')`); // 두 번 눌러도 그대로

    for (const [me, other, otherEntry] of [[O, M, eM], [M, O, eO]] as const) {
      expect(await seesEntry(me, otherEntry)).toBe(0);
      expect(await as(me, `select entry_status('${otherEntry}') as v`)).toEqual([{ v: { status: 'missing' } }]);
      expect((await meta(me)).map((r) => r.author_id)).not.toContain(other);
      expect(await as(me, `select id from profiles where id='${other}'`)).toEqual([]);
      const d = await mine(me);
      expect(d.members.map((x) => x.user_id)).not.toContain(other);
      expect([d.member_count, d.today_count]).toEqual([3, 2]); // 같은 일기장에는 남고, 작성 수에서만 빠진다
      expect(await one<number>(me, `select count(*)::int as v from notifications where actor_id='${other}'`)).toBe(0);
      expect(await as(me, `select id from my_notifications() where actor_id='${other}'`)).toEqual([]);
      await expect(as(me, `select add_comment('${otherEntry}', '안녕')`)).rejects.toThrow('entry_not_found');
      await expect(as(me, `select set_reaction('${otherEntry}', 'hug')`)).rejects.toThrow('entry_not_found');
    }
    expect(await one<number>(O, `select count(*)::int as v from storage.objects where name='${diary}/${eM}/1.jpg'`)).toBe(0);
    expect(await one<number>(K, `select count(*)::int as v from storage.objects where name='${diary}/${eM}/1.jpg'`)).toBe(1);

    // 제3자(K)의 일기: 차단한 사람의 댓글·리액션만 빠지고 수도 맞는다
    expect(await as(O, `select id from comments where entry_id='${eK}'`)).toEqual([]);
    expect((await meta(O)).find((r) => r.author_id === K)).toMatchObject({ reaction_count: 1, comment_count: 0 });
    expect((await meta(K)).find((r) => r.author_id === K)).toMatchObject({ reaction_count: 2, comment_count: 1 });
    expect((await meta(K)).length).toBe(3);
  });

  it('차단당한 쪽은 차단 사실을 알 수 없고, 본인 차단 목록만 보인다', async () => {
    expect(await as(M, `select * from blocks`)).toEqual([]);
    expect(await as(M, `select * from my_blocks()`)).toEqual([]);
    expect(await as<{ user_id: string }>(O, `select user_id, nickname from my_blocks()`)).toEqual([{ user_id: M, nickname: '차단1' }]);
    // 멤버 관리(E2)에는 서로 그대로 보인다
    for (const who of [O, M]) expect((await as(who, `select user_id from diary_member_list(array['${diary}']::uuid[])`)).length).toBe(3);
    expect(await as(X, `select user_id from diary_member_list(array['${diary}']::uuid[])`)).toEqual([]);
    await expect(as(M, `select entry_viewable('${O}', '${diary}', current_date, '${M}')`)).rejects.toThrow(/permission denied/);
    await expect(as(M, `insert into blocks (blocker_id, blocked_id) values ('${O}', '${K}')`)).rejects.toThrow();
    await expect(as(O, `select block_user('${O}')`)).rejects.toThrow('not_member');
    await expect(as(O, `select block_user('${X}')`)).rejects.toThrow('not_member');
  });

  it('차단 관계인 사람의 행동으로는 알림이 생기지 않고, 리액션 묶음에도 더해지지 않는다', async () => {
    const total = async (uid: string) =>
      (await db.query<{ n: number }>(`select count(*)::int as n from notifications where user_id='${uid}'`)).rows[0]!.n;
    const [o, m, k] = [await total(O), await total(M), await total(K)];
    await as(M, `delete from entries where id='${eM}'`);
    eM = await write(M);
    expect([await total(O), await total(M), await total(K)]).toEqual([o, m, k + 1]);
    // 남아 있던 묶음(M, K)에서 M은 수에서 빠진다
    const [r] = await as<{ actor_count: number }>(O, `select actor_count from my_notifications() where type='reaction_created' and entry_id='${eO}'`);
    expect(r).toEqual({ actor_count: 1 });
  });

  it('[B3] 차단 관계인 주인의 일기장 코드는 없는 코드와 같고, 이미 멤버면 그대로', async () => {
    await db.exec(`insert into blocks (blocker_id, blocked_id) values ('${O}', '${X}')`);
    expect(await one(X, `select find_diary_by_code('${code}') as v`)).toEqual(await one(X, `select find_diary_by_code('ZZZZZZ') as v`));
    await db.exec(`delete from blocks where blocked_id='${X}'`);
    expect(await one<{ status: string }>(M, `select find_diary_by_code('${code}') as v`)).toMatchObject({ status: 'already_member' });
  });

  it('[E2] 차단한 사람의 참여 요청에 blocked 표시(차단한 본인에게만)', async () => {
    await as(X, `select request_join('${code}')`);
    const req = () => as<{ blocked: boolean }>(O, `select blocked from diary_join_requests('${diary}')`);
    await db.exec(`insert into blocks (blocker_id, blocked_id) values ('${X}', '${O}')`);
    expect(await req()).toEqual([{ blocked: false }]);
    await db.exec(`insert into blocks (blocker_id, blocked_id) values ('${O}', '${X}')`);
    expect(await req()).toEqual([{ blocked: true }]);
    await db.exec(`delete from blocks where '${X}' in (blocker_id, blocked_id)`);
  });

  it('[G4] 차단 해제는 차단한 사람만, 해제하면 다시 보인다', async () => {
    await as(M, `delete from blocks where blocked_id='${M}'`);
    expect(await seesEntry(O, eM)).toBe(0);
    await as(O, `delete from blocks where blocked_id='${M}'`);
    expect(await seesEntry(O, eM)).toBe(1);
    expect(await seesEntry(M, eO)).toBe(1);
  });

  it('T12 신고한 일기·댓글은 신고한 사람에게만 숨고, 중복 신고는 already_reported', async () => {
    await as(O, `select report_target('entry', '${eM}', 'abuse', ' 메모 ')`);
    expect(await as(O, `select target_id, reason, memo, status from reports`)).toEqual([{ target_id: eM, reason: 'abuse', memo: '메모', status: 'open' }]);
    expect([await seesEntry(O, eM), await seesEntry(K, eM), await seesEntry(M, eM)]).toEqual([0, 1, 1]);
    expect((await meta(O)).map((r) => r.author_id)).not.toContain(M);
    expect(await as(O, `select id from notifications where entry_id='${eM}'`)).toEqual([]);
    await expect(as(O, `select report_target('entry', '${eM}', 'spam')`)).rejects.toThrow('already_reported');

    await as(O, `select report_target('comment', '${cM}', 'spam')`);
    expect(await as(O, `select id from comments where id='${cM}'`)).toEqual([]);
    expect((await as(K, `select id from comments where id='${cM}'`)).length).toBe(1);
    expect((await meta(O)).find((r) => r.author_id === K)).toMatchObject({ comment_count: 0 });

    // 내 글, 볼 수 없는 글, 남의 신고 조회는 안 된다
    await expect(as(K, `select report_target('comment', '${cK}', 'etc')`)).rejects.toThrow('entry_not_found');
    await expect(as(X, `select report_target('entry', '${eM}', 'etc')`)).rejects.toThrow('entry_not_found');
    expect(await as(M, `select * from reports`)).toEqual([]);
    await expect(as(O, `update reports set status='reviewed'`)).rejects.toThrow(/permission denied/);
  });

  it('[B3] 참여 요청 함수를 직접 불러도 틀린 코드 횟수가 쌓여 10회면 잠긴다', async () => {
    const Y = u(9);
    await db.exec(`insert into auth.users values ('${Y}')`);
    await as(Y, completeProfile('코드공주', 'Asia/Seoul'));
    for (let i = 0; i < 10; i++) await as(Y, `select request_join('ZZZZZ${'ABCDEFGHJK'[i]}')`).catch(() => undefined);
    expect(await one<{ status: string }>(Y, `select find_diary_by_code('${code}') as v`)).toMatchObject({ status: 'code_locked' });
    expect(await one(Y, `select request_join('${code}') as v`)).toBeNull();
  });

  it('같은 일기장 멤버라도 접속 시각·정지 상태·약관 기록은 못 읽고, 로그인 전에는 판정 함수를 못 부른다', async () => {
    expect((await as(O, `select nickname, avatar_emoji from profiles where id='${K}'`)).length).toBe(1);
    for (const c of ['last_seen_at', 'status', 'terms_agreed_at']) {
      await expect(as(O, `select ${c} from profiles where id='${K}'`)).rejects.toThrow(/permission denied/);
    }
    await db.exec('set role anon');
    try {
      await expect(db.query(`select is_member('${diary}', '${O}')`)).rejects.toThrow(/permission denied/);
      await expect(db.query(`select is_active_user('${O}')`)).rejects.toThrow(/permission denied/);
    } finally {
      await db.exec('reset role');
    }
  });

  it('리액션 묶음 푸시의 "외 N명"에서도 차단한 사람은 빠진다', async () => {
    await as(O, `select register_push_token('tok-count', 'ios')`);
    await db.exec(`insert into blocks (blocker_id, blocked_id) values ('${O}', '${M}')`);
    const { rows } = await db.query<{ v: { actor_count: number } }>(
      `select push_job(id) as v from notifications where user_id='${O}' and type='reaction_created' and entry_id='${eO}'`);
    await db.exec(`delete from blocks where blocker_id='${O}'; delete from push_tokens where token='tok-count'`);
    expect(rows.map((r) => r.v.actor_count)).toEqual([1]);
  });

  it('프로필 사진은 본인·같은 일기장 멤버·대기 중인 참여 요청 상대만 볼 수 있다', async () => {
    const Z = u(10);
    await db.exec(`insert into auth.users values ('${Z}')`);
    await as(Z, completeProfile('사진공주', 'Asia/Seoul'));
    await db.exec(`insert into storage.objects (bucket_id, name) select 'avatars', x || '.jpg' from unnest(array['${O}','${M}','${Z}']) x`);
    const sees = async (me: string) =>
      (await as<{ name: string }>(me, `select name from storage.objects where bucket_id='avatars'`)).map((r) => r.name.slice(0, -4)).sort();

    expect(await sees(Z)).toEqual([Z]); // 코드를 알기 전에는 남의 사진도, 목록도 못 본다
    expect(await sees(K)).toEqual([O, M]);
    const req = await one<string>(Z, `select request_join('${code}') as v`);
    expect(await sees(Z)).toEqual([O, Z]); // 주인만. 다른 멤버는 아직
    expect(await sees(O)).toEqual([O, M, Z]);
    expect(await sees(K)).toEqual([O, M]);
    await as(Z, `select cancel_request('${req}')`);
    expect([await sees(Z), await sees(O)]).toEqual([[Z], [O, M]]);

    // 차단해도 멤버 목록(E2)의 사진은 그대로라 차단 사실이 드러나지 않는다
    await db.exec(`insert into blocks (blocker_id, blocked_id) values ('${O}', '${M}')`);
    expect(await sees(M)).toEqual([O, M]);
    await db.exec(`delete from blocks where blocker_id='${O}'; delete from storage.objects where bucket_id='avatars'`);
  });

  it('[G2] 앱 잠금을 켠 기기의 토큰은 masked로 나간다', async () => {
    await as(K, `select register_push_token('tok-lock', 'ios', true)`);
    await as(K, `select register_push_token('tok-open', 'android')`);
    const { rows } = await db.query<{ v: { tokens: string[]; masked: string[] } }>(
      `select push_job(id) as v from notifications where user_id='${K}' and type='entry_created' limit 1`);
    expect(rows[0]!.v.tokens.sort()).toEqual(['tok-lock', 'tok-open']);
    expect(rows[0]!.v.masked).toEqual(['tok-lock']);
    await as(K, `select register_push_token('tok-lock', 'ios', false)`);
    expect(await as(K, `select token from push_tokens where masked`)).toEqual([]);
  });

  it('T26 정지된 계정은 쓰기가 모두 막힌다', async () => {
    await db.exec(`update profiles set status='suspended' where id='${M}'`);
    expect(await as(M, `select status from touch_session('Asia/Seoul')`)).toEqual([{ status: 'suspended' }]);
    const t = `public.user_today('${M}')`;
    for (const q of [
      `select save_entry(gen_random_uuid(), '${diary}'::uuid, ${t}, 'happy', '정지된 계정', '{}'::text[], ${t})`,
      `select add_comment('${eK}', '정지')`, `select set_reaction('${eK}', 'hug')`,
      `select create_diary('정지 일기장', 'cover_1', false, 7::smallint)`, `select request_join('${code}')`,
      `select block_user('${K}')`, `select report_target('entry', '${eK}', 'etc')`, `select leave_diary('${diary}')`,
    ]) await expect(as(M, q), q).rejects.toThrow('suspended');
    for (const q of [
      `update profiles set nickname='바꿈' where id='${M}' returning id`, `update user_settings set push_entry=false returning user_id`,
      `update diary_members set muted=true where user_id='${M}' returning user_id`, `delete from entries where id='${eM}' returning id`,
      `delete from comments where id='${cM}' returning id`,
    ]) expect(await as(M, q), q).toEqual([]);
    await expect(as(M, `insert into storage.objects (bucket_id, name) values ('avatars', '${M}.jpg')`)).rejects.toThrow(/row-level security/);
  });
});
