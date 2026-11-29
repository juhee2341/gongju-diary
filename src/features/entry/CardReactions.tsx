/**
 * [C4] 카드에서 바로 반응: 하단 반응 버튼(리액션 수, 0이면 "반응". 내가 남겼으면 그 아이콘 + primary 테두리) · 댓글 수.
 * 버튼 탭 → 카드 안에 리액션 6종 선택줄(다시 탭하면 닫힘, 한 번에 한 카드는 부모가 관리).
 * 선택 = 추가·교체, 같은 것 = 취소(D2와 같은 규칙). 이 영역의 탭은 카드 탭(→ D2)으로 넘어가지 않는다
 */
import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Icon, ReactionIcon } from '@/components/art';
import { Text } from '@/components/Text';
import { useToast } from '@/components/Toast';
import { MIN_TOUCH } from '@/constants/policy';
import { REACTIONS, type Reaction } from '@/constants/reactions';
import { errorCopy, fill, ko, reactionLabels } from '@/copy/ko';
import { AppError } from '@/lib/supabase';
import { useTheme } from '@/theme/ThemeProvider';
import { fontSize, radius, spacing, stroke } from '@/theme/tokens';
import { nextReaction } from './reactionRule';
import { setReaction, useInvalidateReactions } from './reactions';

const BUTTON_ICON = 18;
const PICK_ICON = 30;

type Props = {
  entryId: string;
  count: number;
  comments: number;
  mine: Reaction | null;
  open: boolean;
  onToggle: () => void;
  onDone: () => void;
};

export function CardReactions({ entryId, count, comments, mine, open, onToggle, onDone }: Props) {
  const { colors } = useTheme();
  const toast = useToast();
  const invalidate = useInvalidateReactions();
  const [busy, setBusy] = useState(false);

  const pick = async (r: Reaction) => {
    setBusy(true);
    void Haptics.selectionAsync().catch(() => undefined);
    try {
      await setReaction(entryId, nextReaction(mine, r));
      await invalidate(entryId);
      onDone();
    } catch (e) {
      toast(errorCopy[e instanceof AppError ? e.code : 'network']);
    } finally {
      setBusy(false);
    }
  };

  return (
    // 이 영역의 터치는 여기서 끝낸다(카드 탭과 겹치지 않게)
    <View onStartShouldSetResponder={() => true} style={styles.wrap}>
      <View style={styles.footer}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={count > 0 ? fill(ko.entry.reactionTotal, { N: count }) : ko.day.react}
          accessibilityHint={open ? ko.day.reactClose : ko.day.reactOpen}
          accessibilityState={{ expanded: open, selected: !!mine }}
          onPress={onToggle}
          hitSlop={spacing.xs}
          style={({ pressed }) => [
            styles.button,
            {
              borderColor: mine ? colors.primary : colors.line,
              backgroundColor: mine ? colors.primarySoft : colors.surface,
              opacity: pressed ? 0.7 : 1,
            },
          ]}
        >
          {mine ? <ReactionIcon reaction={mine} size={BUTTON_ICON} /> : <Icon name="plus" size={BUTTON_ICON} color={colors.textSub} />}
          <Text style={[styles.buttonText, { color: mine ? colors.primaryText : colors.textSub }]}>
            {count > 0 ? count : ko.day.react}
          </Text>
        </Pressable>
        {comments > 0 && (
          <Text style={[styles.comments, { color: colors.textSub }]}>{fill(ko.entry.comments, { N: comments })}</Text>
        )}
      </View>

      {open && (
        <View style={[styles.picker, { borderColor: colors.line, backgroundColor: colors.background }]} accessibilityRole="radiogroup">
          {REACTIONS.map((r) => {
            const on = mine === r;
            return (
              <Pressable
                key={r}
                disabled={busy}
                accessibilityRole="radio"
                accessibilityLabel={reactionLabels[r]}
                accessibilityState={{ checked: on, disabled: busy }}
                onPress={() => void pick(r)}
                style={[styles.pick, on && { backgroundColor: colors.primarySoft, borderColor: colors.primary }]}
              >
                <ReactionIcon reaction={r} size={PICK_ICON} />
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  footer: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: MIN_TOUCH - spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    borderWidth: stroke.thin,
  },
  buttonText: { fontSize: fontSize.sub },
  comments: { fontSize: fontSize.caption },
  picker: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: spacing.xs,
    borderRadius: radius.full,
    borderWidth: stroke.thin,
  },
  pick: {
    minWidth: MIN_TOUCH,
    minHeight: MIN_TOUCH,
    borderRadius: radius.full,
    borderWidth: stroke.thin,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
