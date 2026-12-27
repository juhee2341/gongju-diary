/**
 * 로그인 후(하단 탭 레이아웃)에서 한 번: 토큰 등록, 푸시 수신·탭 처리, 앱 아이콘 배지 맞추기.
 * - 앱 사용 중 수신: 관련 데이터 갱신 + 인앱 배너(실시간 구독은 쓰지 않는다)
 * - 탭(백그라운드·종료 상태 포함): 알림 종류 표의 "탭하면" 화면으로. 읽음 처리
 * - 앱 잠금이 켜져 있으면 화면은 잠금(LockGate) 아래에서 열리고, 풀면 보인다
 */
import { useQueryClient } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';
import type { PushType } from '@/copy/push';
import { markRead, useUnreadCount } from './api';
import { pushSupported, registerDevice, setAppBadge } from './device';
import { useNotificationUi } from './NotificationProvider';
import { notificationHref } from './route';

type PushData = { type?: PushType; diary_id?: string; entry_id?: string; notification_id?: string };

export function useNotificationBridge() {
  const router = useRouter();
  const qc = useQueryClient();
  const { showBanner } = useNotificationUi();
  const unread = useUnreadCount();
  const handled = useRef<string | null>(null);

  const open = useCallback(
    (data: PushData) => {
      if (!data.type) return;
      if (data.notification_id) {
        void markRead(data.notification_id)
          .catch(() => undefined)
          .finally(() => void qc.invalidateQueries({ queryKey: ['notifications'] }));
      }
      const href = notificationHref({ type: data.type, diary_id: data.diary_id, entry_id: data.entry_id });
      if (href) router.push(href);
    },
    [qc, router],
  );

  useEffect(() => {
    if (!pushSupported) return;
    void registerDevice().catch(() => undefined);
    const received = Notifications.addNotificationReceivedListener((n) => {
      void qc.invalidateQueries();
      const data = n.request.content.data as PushData;
      const body = n.request.content.body;
      if (body) showBanner({ body, onPress: () => open(data) });
    });
    const tapped = Notifications.addNotificationResponseReceivedListener((r) => {
      handled.current = r.notification.request.identifier;
      open(r.notification.request.content.data as PushData);
    });
    // 앱이 꺼져 있을 때 푸시를 눌러 실행한 경우
    void Notifications.getLastNotificationResponseAsync().then((r) => {
      if (!r || handled.current === r.notification.request.identifier) return;
      handled.current = r.notification.request.identifier;
      open(r.notification.request.content.data as PushData);
      void Notifications.clearLastNotificationResponseAsync();
    });
    return () => {
      received.remove();
      tapped.remove();
    };
  }, [open, qc, showBanner]);

  useEffect(() => {
    if (unread.data !== undefined) void setAppBadge(unread.data);
  }, [unread.data]);
}
