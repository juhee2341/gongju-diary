/**
 * SVG 레지스트리 — assets/는 design/assets에서 가져온 그림(docs/design.md '아이콘·로고·앱 아이콘').
 * 이 파일은 assets 폴더 목록과 같아야 한다. 시스템 이모지·아이콘 라이브러리로 대신하지 않는다.
 */
import type { FC } from 'react';
import type { SvgProps } from 'react-native-svg';
import UiBack from '../../../assets/icons/ui/back.svg';
import UiBell from '../../../assets/icons/ui/bell.svg';
import UiBlock from '../../../assets/icons/ui/block.svg';
import UiCalendar from '../../../assets/icons/ui/calendar.svg';
import UiCamera from '../../../assets/icons/ui/camera.svg';
import UiCheck from '../../../assets/icons/ui/check.svg';
import UiClock from '../../../assets/icons/ui/clock.svg';
import UiClose from '../../../assets/icons/ui/close.svg';
import UiCopy from '../../../assets/icons/ui/copy.svg';
import UiDelete from '../../../assets/icons/ui/delete.svg';
import UiDoc from '../../../assets/icons/ui/doc.svg';
import UiDoor from '../../../assets/icons/ui/door.svg';
import UiDown from '../../../assets/icons/ui/down.svg';
import UiDownload from '../../../assets/icons/ui/download.svg';
import UiFlag from '../../../assets/icons/ui/flag.svg';
import UiHome from '../../../assets/icons/ui/home.svg';
import UiInfo from '../../../assets/icons/ui/info.svg';
import UiLink from '../../../assets/icons/ui/link.svg';
import UiLock from '../../../assets/icons/ui/lock.svg';
import UiMail from '../../../assets/icons/ui/mail.svg';
import UiMoon from '../../../assets/icons/ui/moon.svg';
import UiMore from '../../../assets/icons/ui/more.svg';
import UiNext from '../../../assets/icons/ui/next.svg';
import UiOffline from '../../../assets/icons/ui/offline.svg';
import UiPencil from '../../../assets/icons/ui/pencil.svg';
import UiPhoto from '../../../assets/icons/ui/photo.svg';
import UiPin from '../../../assets/icons/ui/pin.svg';
import UiPlus from '../../../assets/icons/ui/plus.svg';
import UiRefresh from '../../../assets/icons/ui/refresh.svg';
import UiSearch from '../../../assets/icons/ui/search.svg';
import UiSend from '../../../assets/icons/ui/send.svg';
import UiSettings from '../../../assets/icons/ui/settings.svg';
import UiShare from '../../../assets/icons/ui/share.svg';
import UiShield from '../../../assets/icons/ui/shield.svg';
import UiTrash from '../../../assets/icons/ui/trash.svg';
import UiUnlock from '../../../assets/icons/ui/unlock.svg';
import UiUser from '../../../assets/icons/ui/user.svg';
import UiUsers from '../../../assets/icons/ui/users.svg';
import UiWarn from '../../../assets/icons/ui/warn.svg';
import EmoAngry from '../../../assets/icons/emotion/angry.svg';
import EmoCalm from '../../../assets/icons/emotion/calm.svg';
import EmoExcited from '../../../assets/icons/emotion/excited.svg';
import EmoHappy from '../../../assets/icons/emotion/happy.svg';
import EmoLove from '../../../assets/icons/emotion/love.svg';
import EmoProud from '../../../assets/icons/emotion/proud.svg';
import EmoSad from '../../../assets/icons/emotion/sad.svg';
import EmoSoso from '../../../assets/icons/emotion/soso.svg';
import EmoTired from '../../../assets/icons/emotion/tired.svg';
import EmoWorried from '../../../assets/icons/emotion/worried.svg';
import RxCrown from '../../../assets/icons/reaction/crown.svg';
import RxHeart from '../../../assets/icons/reaction/heart.svg';
import RxHug from '../../../assets/icons/reaction/hug.svg';
import RxLaugh from '../../../assets/icons/reaction/laugh.svg';
import RxSparkle from '../../../assets/icons/reaction/sparkle.svg';
import RxWow from '../../../assets/icons/reaction/wow.svg';
import AvBallet from '../../../assets/icons/avatar/ballet.svg';
import AvBear from '../../../assets/icons/avatar/bear.svg';
import AvBlossom from '../../../assets/icons/avatar/blossom.svg';
import AvBubble from '../../../assets/icons/avatar/bubble.svg';
import AvBunny from '../../../assets/icons/avatar/bunny.svg';
import AvButterfly from '../../../assets/icons/avatar/butterfly.svg';
import AvCake from '../../../assets/icons/avatar/cake.svg';
import AvCastle from '../../../assets/icons/avatar/castle.svg';
import AvCat from '../../../assets/icons/avatar/cat.svg';
import AvChick from '../../../assets/icons/avatar/chick.svg';
import AvCrown from '../../../assets/icons/avatar/crown.svg';
import AvCupcake from '../../../assets/icons/avatar/cupcake.svg';
import AvGem from '../../../assets/icons/avatar/gem.svg';
import AvHeart from '../../../assets/icons/avatar/heart.svg';
import AvMoon from '../../../assets/icons/avatar/moon.svg';
import AvPeach from '../../../assets/icons/avatar/peach.svg';
import AvPrincess from '../../../assets/icons/avatar/princess.svg';
import AvRainbow from '../../../assets/icons/avatar/rainbow.svg';
import AvRibbon from '../../../assets/icons/avatar/ribbon.svg';
import AvStar from '../../../assets/icons/avatar/star.svg';
import AvStrawberry from '../../../assets/icons/avatar/strawberry.svg';
import AvTulip from '../../../assets/icons/avatar/tulip.svg';
import AvUnicorn from '../../../assets/icons/avatar/unicorn.svg';
import AvWand from '../../../assets/icons/avatar/wand.svg';
import IlCloud from '../../../assets/illust/cloud.svg';
import IlDiary from '../../../assets/illust/diary.svg';
import IlLetter from '../../../assets/illust/letter.svg';
import IlLock from '../../../assets/illust/lock.svg';
import IlTogether from '../../../assets/illust/together.svg';
import IlWrite from '../../../assets/illust/write.svg';
import LogoSymbol from '../../../assets/logo/symbol.svg';
import LogoSymbolSmall from '../../../assets/logo/symbol-small.svg';
import LogoWordmark from '../../../assets/logo/wordmark.svg';
import LogoWordmarkMono from '../../../assets/logo/wordmark-mono.svg';
import LogoWordmarkPlain from '../../../assets/logo/wordmark-plain.svg';

export const uiIcons = {
  back: UiBack,
  bell: UiBell,
  block: UiBlock,
  calendar: UiCalendar,
  camera: UiCamera,
  check: UiCheck,
  clock: UiClock,
  close: UiClose,
  copy: UiCopy,
  delete: UiDelete,
  doc: UiDoc,
  door: UiDoor,
  down: UiDown,
  download: UiDownload,
  flag: UiFlag,
  home: UiHome,
  info: UiInfo,
  link: UiLink,
  lock: UiLock,
  mail: UiMail,
  moon: UiMoon,
  more: UiMore,
  next: UiNext,
  offline: UiOffline,
  pencil: UiPencil,
  photo: UiPhoto,
  pin: UiPin,
  plus: UiPlus,
  refresh: UiRefresh,
  search: UiSearch,
  send: UiSend,
  settings: UiSettings,
  share: UiShare,
  shield: UiShield,
  trash: UiTrash,
  unlock: UiUnlock,
  user: UiUser,
  users: UiUsers,
  warn: UiWarn,
} satisfies Record<string, FC<SvgProps>>;

export const emotionArt = {
  angry: EmoAngry,
  calm: EmoCalm,
  excited: EmoExcited,
  happy: EmoHappy,
  love: EmoLove,
  proud: EmoProud,
  sad: EmoSad,
  soso: EmoSoso,
  tired: EmoTired,
  worried: EmoWorried,
} satisfies Record<string, FC<SvgProps>>;

export const reactionArt = {
  crown: RxCrown,
  heart: RxHeart,
  hug: RxHug,
  laugh: RxLaugh,
  sparkle: RxSparkle,
  wow: RxWow,
} satisfies Record<string, FC<SvgProps>>;

export const avatarArt = {
  ballet: AvBallet,
  bear: AvBear,
  blossom: AvBlossom,
  bubble: AvBubble,
  bunny: AvBunny,
  butterfly: AvButterfly,
  cake: AvCake,
  castle: AvCastle,
  cat: AvCat,
  chick: AvChick,
  crown: AvCrown,
  cupcake: AvCupcake,
  gem: AvGem,
  heart: AvHeart,
  moon: AvMoon,
  peach: AvPeach,
  princess: AvPrincess,
  rainbow: AvRainbow,
  ribbon: AvRibbon,
  star: AvStar,
  strawberry: AvStrawberry,
  tulip: AvTulip,
  unicorn: AvUnicorn,
  wand: AvWand,
} satisfies Record<string, FC<SvgProps>>;

export const illustArt = {
  cloud: IlCloud,
  diary: IlDiary,
  letter: IlLetter,
  lock: IlLock,
  together: IlTogether,
  write: IlWrite,
} satisfies Record<string, FC<SvgProps>>;

export const logoArt = {
  symbol: LogoSymbol,
  'symbol-small': LogoSymbolSmall,
  wordmark: LogoWordmark,
  'wordmark-mono': LogoWordmarkMono,
  'wordmark-plain': LogoWordmarkPlain,
} satisfies Record<string, FC<SvgProps>>;
