import { INVITE_CODE } from '@/constants/policy';

/** [B3] 대문자로, 허용 문자(A~Z·2~9 중 O·I 제외)만, 6자까지 — 붙여넣기도 6칸에 나눠 들어간다 */
export function normalizeCode(raw: string): string {
  return raw
    .toUpperCase()
    .split('')
    .filter((c) => INVITE_CODE.alphabet.includes(c))
    .join('')
    .slice(0, INVITE_CODE.length);
}

/**
 * [B3] 붙여넣기: 클립보드 글(공유 문구·링크 포함)에서 초대 코드 6자리를 뽑는다. 없으면 null.
 * 영문·숫자 덩어리 중 길이가 정확히 6이고 허용 문자만인 것. 원래 대문자인 덩어리를 먼저 본다.
 */
export function extractCode(text: string): string | null {
  const tokens = text.split(/[^A-Za-z0-9]+/).filter((t) => t.length === INVITE_CODE.length);
  const valid = (t: string) => t.split('').every((c) => INVITE_CODE.alphabet.includes(c));
  const upper = tokens.find((t) => t === t.toUpperCase() && valid(t));
  if (upper) return upper;
  const any = tokens.map((t) => t.toUpperCase()).find(valid);
  return any ?? null;
}
