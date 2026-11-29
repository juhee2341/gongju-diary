/** 홈 탭 스택: B1 → C1~C4, D2, E1·E2 (screens.md 공통 규칙 내비게이션). 헤더는 디자인 상단 바 */
import { Stack } from 'expo-router';
import { StackHeader } from '@/components/TopBar';
import { ko } from '@/copy/ko';
import { useTheme } from '@/theme/ThemeProvider';

export default function HomeStack() {
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{
        header: (props) => <StackHeader {...props} />,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="diary/[id]/index" options={{ title: '' }} />
      <Stack.Screen name="diary/[id]/settings" options={{ title: ko.diarySettings.title }} />
      <Stack.Screen name="diary/[id]/day/[date]" options={{ title: '' }} />
      <Stack.Screen name="diary/[id]/members" options={{ title: ko.members.title }} />
      <Stack.Screen name="requests" options={{ title: ko.requests.title }} />
      <Stack.Screen name="entry/[id]" options={{ title: '' }} />
    </Stack>
  );
}
