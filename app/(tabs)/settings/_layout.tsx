/** 설정 탭 스택: G1 → G2(잠금·비밀번호), G3, G4(차단 목록·계정 삭제) */
import { Stack } from 'expo-router';
import { StackHeader } from '@/components/TopBar';
import { ko } from '@/copy/ko';
import { useTheme } from '@/theme/ThemeProvider';

export const unstable_settings = { anchor: 'index' };

export default function SettingsStack() {
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{
        header: (props) => <StackHeader {...props} />,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="notifications" options={{ title: ko.notiSettings.title }} />
      <Stack.Screen name="app-lock" options={{ title: ko.appLock.title }} />
      <Stack.Screen name="pin" options={{ title: ko.appLock.pinTitle }} />
      <Stack.Screen name="blocked" options={{ title: ko.safety.listTitle }} />
      <Stack.Screen name="delete-account" options={{ title: ko.deleteAccount.title }} />
    </Stack>
  );
}
