/**
 * send_push — DB(pg_net)가 부르는 푸시 발송 함수. docs/spec.md '서버 함수', '푸시 데이터'
 *
 * 받는 값: { jobs: Job[] } — public.push_job() / public.reminder_jobs()가 만든다.
 * 설정·뮤트·토큰 판단은 DB에서 끝났고, 여기서는 문구를 만들어 Expo Push로 보내고
 * DeviceNotRegistered 토큰을 지운다(G3 '발송 실패 토큰은 삭제').
 *
 * 인증: x-push-secret 헤더 = PUSH_SECRET(Edge Function 시크릿) = vault 'push_secret'.
 * 배포: supabase functions deploy send_push --no-verify-jwt
 */
import { createClient } from 'npm:@supabase/supabase-js@2';
import { NOTI_EXCERPT_CHARS } from '../../../src/constants/push.ts';
import { notificationText, pushCopy, type PushType } from '../../../src/copy/push.ts';

type Job = {
  tokens: string[];
  /** 앱 잠금을 켠 기기의 토큰(tokens의 일부): 미리보기를 가린다(G2) */
  masked?: string[];
  type: PushType;
  snapshot: { nickname?: string; diary_name?: string; entry_date?: string; excerpt?: string; count?: number; days?: number };
  actor_count: number;
  badge: number;
  data: Record<string, string>;
};

type ExpoMessage = {
  to: string;
  title: string;
  body: string;
  data: Record<string, string>;
  badge: number;
  sound: 'default';
  channelId: 'default';
};

type ExpoTicket = { status: 'ok' | 'error'; details?: { error?: string } };

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
/** Expo Push 한 요청 최대 메시지 수 */
const EXPO_BATCH = 100;

const segmenter = new Intl.Segmenter('ko', { granularity: 'grapheme' });

function excerpt(s = ''): string {
  return Array.from(segmenter.segment(s), (x) => x.segment).slice(0, NOTI_EXCERPT_CHARS).join('');
}

/** 'YYYY-MM-DD' → 'M월 D일' (앱의 formatMonthDay와 같은 모양) */
function monthDay(d = ''): string {
  const [, m, day] = d.split('-');
  return m && day ? `${Number(m)}월 ${Number(day)}일` : '';
}

function bodyOf(job: Job): string {
  const s = job.snapshot ?? {};
  return notificationText(job.type, {
    nickname: s.nickname,
    diary: s.diary_name,
    date: monthDay(s.entry_date),
    excerpt: excerpt(s.excerpt),
    others: Math.max(0, (job.actor_count ?? 1) - 1),
    count: s.count ?? 0,
    days: s.days, // owner_claim_requested(9단계): OWNER_CLAIM_WAIT
  });
}

Deno.serve(async (req) => {
  const secret = Deno.env.get('PUSH_SECRET');
  if (!secret || req.headers.get('x-push-secret') !== secret) return new Response('forbidden', { status: 403 });

  const { jobs = [] } = (await req.json()) as { jobs?: Job[] };
  const messages: ExpoMessage[] = jobs.flatMap((job) =>
    job.tokens.map((to) => ({
      to,
      title: pushCopy.title,
      body: job.masked?.includes(to) ? pushCopy.hidden : bodyOf(job),
      data: job.data,
      badge: job.badge,
      sound: 'default' as const,
      channelId: 'default' as const,
    })),
  );

  const dead: string[] = [];
  for (let i = 0; i < messages.length; i += EXPO_BATCH) {
    const batch = messages.slice(i, i + EXPO_BATCH);
    const res = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(batch),
    });
    if (!res.ok) {
      console.error('expo push failed', res.status, await res.text());
      continue;
    }
    const { data } = (await res.json()) as { data: ExpoTicket[] };
    data.forEach((t, k) => {
      if (t.status === 'error' && t.details?.error === 'DeviceNotRegistered') dead.push(batch[k]!.to);
    });
  }

  if (dead.length > 0) {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    await admin.from('push_tokens').delete().in('token', dead);
  }

  return Response.json({ sent: messages.length, removed: dead.length });
});
