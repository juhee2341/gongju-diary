/** [D2, C4] 리액션 규칙: 1인 1개. 다른 것 = 추가·교체, 같은 것 = 취소(null) */
import type { Reaction } from '@/constants/reactions';

export const nextReaction = (mine: Reaction | null, picked: Reaction): Reaction | null => (mine === picked ? null : picked);
