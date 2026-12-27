/** 설정 탭 스택: G1 → G3(이후 G2·G4) */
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
      <Stack.Screen name="delete-account" options={{ title: ko.deleteAccount.title }} />
    </Stack>
  );
}
