/**
 * 알림 문구 — docs/spec.md '알림 종류'. F1 목록과 푸시(send_push)가 같은 문구를 쓴다.
 * Edge Function(Deno)도 이 파일을 상대 경로로 가져가므로 다른 모듈을 import하지 않는다. 앱은 ko.ts를 통해 쓴다.
 */

export type NotificationType =
  | 'entry_created'
  | 'comment_created'
  | 'reaction_created'
  | 'join_requested'
  | 'join_approved'
  | 'join_rejected'
  | 'member_joined'
  | 'member_left'
  | 'member_removed'
  | 'owner_transferred'
  | 'diary_deleted'
  | 'owner_claim_requested'
  | 'owner_claim_rejected';

export type PushType = NotificationType | 'reminder';

/** 문구 재료. 날짜(M월 D일)·댓글 앞 20자 자르기는 부르는 쪽에서 미리 해 둔다 */
export type NotificationVars = {
  nickname: string;
  diary: string;
  date: string;
  excerpt: string;
  /** 리액션 묶음에서 최신 행동자를 뺀 수 */
  others: number;
  /** 리마인드: 오늘 쓴 다른 멤버 수 */
  count: number;
  /** owner_claim_requested: OWNER_CLAIM_WAIT */
  days: number;
};

export const pushCopy = {
  /** 푸시 제목 */
  title: '공주일기',
  /** 잠금 켜짐 상태의 미리보기 대체 문구(G2) */
  hidden: '새 소식이 있어요',
  /** 닉네임이 없을 때(탈퇴한 사람) — screens.md 공통 규칙 */
  goneNickname: '떠난 공주',
  /** 일기장 이름이 없을 때 */
  goneDiary: '사라진 일기장',
  items: {
    entry_created: '{nickname}님이 {date} 일기를 썼어요 · {diary}',
    comment_created: '{nickname}님이 댓글을 남겼어요: {excerpt}',
    reaction_created: '{nickname}님이 일기에 반응했어요',
    reaction_created_many: '{nickname}님 외 {others}명이 일기에 반응했어요',
    join_requested: '{nickname}님이 {diary}에 들어오고 싶어 해요',
    join_approved: '{diary}에 들어왔어요!',
    join_rejected: '{diary} 참여 요청이 거절되었어요',
    member_joined: '{nickname}님이 새로 들어왔어요 · {diary}',
    member_left: '{nickname}님이 떠났어요 · {diary}',
    member_removed: '{diary}에서 나가게 되었어요',
    owner_transferred: '{diary}의 주인이 되었어요',
    diary_deleted: '{diary}이 삭제되었어요',
    owner_claim_requested: '{nickname}님이 {diary} 주인을 맡고 싶어 해요. {days}일 안에 거절하지 않으면 넘어가요',
    owner_claim_rejected: '{diary} 주인이 계속 맡기로 했어요',
    reminder: '오늘 {count}명이 일기를 썼어요. 내 일기를 쓰면 열려요',
    reminder_none: '오늘 하루는 어땠어요?',
  },
} as const;

function fillVars(template: string, vars: Partial<NotificationVars>): string {
  return template.replace(/\{([^{}]+)\}/g, (m, k: string) => {
    const v = vars[k as keyof NotificationVars];
    return v === undefined ? m : String(v);
  });
}

/** 알림 한 줄 문구 */
export function notificationText(type: PushType, vars: Partial<NotificationVars>): string {
  const items = pushCopy.items;
  const v = {
    ...vars,
    nickname: vars.nickname || pushCopy.goneNickname,
    diary: vars.diary || pushCopy.goneDiary,
  };
  if (type === 'reaction_created' && (vars.others ?? 0) > 0) return fillVars(items.reaction_created_many, v);
  if (type === 'reminder' && !(vars.count ?? 0)) return items.reminder_none;
  return fillVars(items[type], v);
}
