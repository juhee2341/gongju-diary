/** 하단 탭 3개: 홈(B1) · 알림(F1) · 설정(G1). 모양·표시 규칙은 TabBar */
import { Tabs } from 'expo-router';
import { TabBar } from '@/components/TabBar';
import { ko } from '@/copy/ko';
import { useNotificationBridge } from '@/features/notification/useNotificationBridge';
import { useTheme } from '@/theme/ThemeProvider';

export default function TabsLayout() {
  const { colors } = useTheme();
  useNotificationBridge();
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.background } }}
    >
      <Tabs.Screen name="home" options={{ title: ko.tabs.home }} />
      <Tabs.Screen name="notifications" options={{ title: ko.tabs.notifications }} />
      <Tabs.Screen name="settings" options={{ title: ko.tabs.settings }} />
    </Tabs>
  );
}
