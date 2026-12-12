import {
  mdiArrowDownBold,
  mdiArrowLeftBold,
  mdiArrowRightBold,
  mdiArrowULeftTop,
  mdiArrowUpBold,
  mdiChevronDown,
  mdiChevronUp,
  mdiClose,
  mdiCog,
  mdiFastForward,
  mdiHome,
  mdiInformationOutline,
  mdiKeyboardOutline,
  mdiPin,
  mdiPinOff,
  mdiPlayPause,
  mdiPlus,
  mdiPower,
  mdiRefresh,
  mdiRemoteTv,
  mdiRemoteTvOff,
  mdiRewind,
  mdiTelevision,
  mdiTrashCanOutline,
  mdiVideoBox,
  mdiVolumeMinus,
  mdiVolumeMute,
  mdiVolumePlus,
  mdiYoutube,
} from '@mdi/js';

// Mêmes noms d'icônes Material Design que l'app mobile.
const ICONS = {
  'arrow-down-bold': mdiArrowDownBold,
  'arrow-left-bold': mdiArrowLeftBold,
  'arrow-right-bold': mdiArrowRightBold,
  'arrow-u-left-top': mdiArrowULeftTop,
  'arrow-up-bold': mdiArrowUpBold,
  'chevron-down': mdiChevronDown,
  'chevron-up': mdiChevronUp,
  close: mdiClose,
  cog: mdiCog,
  'fast-forward': mdiFastForward,
  home: mdiHome,
  'information-outline': mdiInformationOutline,
  'keyboard-outline': mdiKeyboardOutline,
  pin: mdiPin,
  'pin-off': mdiPinOff,
  'play-pause': mdiPlayPause,
  plus: mdiPlus,
  power: mdiPower,
  refresh: mdiRefresh,
  'remote-tv': mdiRemoteTv,
  'remote-tv-off': mdiRemoteTvOff,
  rewind: mdiRewind,
  television: mdiTelevision,
  'trash-can-outline': mdiTrashCanOutline,
  'video-box': mdiVideoBox,
  'volume-minus': mdiVolumeMinus,
  'volume-mute': mdiVolumeMute,
  'volume-plus': mdiVolumePlus,
  youtube: mdiYoutube,
} as const;

export type IconName = keyof typeof ICONS;

type Props = { name: IconName; size?: number; color?: string; className?: string };

export function Icon({ name, size = 24, color = 'currentColor', className }: Props) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
      <path d={ICONS[name]} fill={color} />
    </svg>
  );
}
