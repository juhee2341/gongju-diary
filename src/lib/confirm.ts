/**
 * [공통 문구] 확인창: 제목 1줄 + 설명 + 버튼 2개(오른쪽이 실행).
 * 되돌릴 수 없는 실행은 destructive(danger).
 */
import { Alert, Platform } from 'react-native';
import { ko } from '@/copy/ko';

export function confirm(opts: { title: string; message?: string; ok: string; destructive?: boolean }): Promise<boolean> {
  // react-native-web의 Alert는 아무것도 하지 않아, 웹 미리보기에서는 브라우저 확인창으로 대신한다
  if (Platform.OS === 'web') return Promise.resolve(window.confirm([opts.title, opts.message].filter(Boolean).join('\n')));
  return new Promise((resolve) => {
    Alert.alert(
      opts.title,
      opts.message,
      [
        { text: ko.common.cancel, style: 'cancel', onPress: () => resolve(false) },
        { text: opts.ok, style: opts.destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}
