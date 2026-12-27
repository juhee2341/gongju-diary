/**
 * 기기 알림(expo-notifications): 권한, Expo 푸시 토큰 등록, 앱 아이콘 배지, 안드로이드 채널.
 * 웹 미리보기에서는 모두 건너뛴다. 토큰은 EAS projectId가 있어야 받을 수 있다(app.json extra.eas.projectId).
 */
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { ko } from '@/copy/ko';
import { withoutLock } from '@/features/lock/external';
import { lockStore } from '@/features/lock/store';
import { registerPushToken } from './api';

export const pushSupported = Platform.OS === 'ios' || Platform.OS === 'android';

// 앱을 쓰는 중 받은 푸시는 시스템 배너 대신 앱 안 배너로 보여준다(screens.md 공통 규칙 '네트워크·로딩')
if (pushSupported) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: false,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: true,
    }),
  });
}

export type PermissionState = 'granted' | 'denied' | 'undetermined';

export async function getPermission(): Promise<PermissionState> {
  if (!pushSupported) return 'denied';
  const p = await Notifications.getPermissionsAsync();
  if (p.granted || p.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL) return 'granted';
  return p.canAskAgain ? 'undetermined' : 'denied';
}

/** 시스템 팝업. 이미 정해졌으면 팝업 없이 현재 상태를 돌려준다 */
export async function requestPermission(): Promise<PermissionState> {
  if (!pushSupported) return 'denied';
  const p = await withoutLock(() => Notifications.requestPermissionsAsync());
  return p.granted ? 'granted' : 'denied';
}

function projectId(): string | undefined {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  return extra?.eas?.projectId ?? Constants.easConfig?.projectId;
}

/** 권한이 있으면 토큰을 서버에 등록(앱 실행마다, 토큰이 바뀌어도 맞춰진다) */
export async function registerDevice(): Promise<void> {
  if (!pushSupported || (await getPermission()) !== 'granted') return;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: ko.notifications.title,
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  const id = projectId();
  if (!id) {
    if (__DEV__) console.warn('[push] app.json extra.eas.projectId가 없어 푸시 토큰을 받지 않아요 (eas init)');
    return;
  }
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: id });
  await lockStore.load();
  await registerPushToken(token, Platform.OS as 'ios' | 'android', lockStore.get().enabled);
}

export async function setAppBadge(count: number): Promise<void> {
  if (!pushSupported) return;
  await Notifications.setBadgeCountAsync(count).catch(() => undefined);
}
