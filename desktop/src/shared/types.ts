// Types partagés entre le process principal (Node), le preload et l'interface.

export type ConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'pairing_required'
  | 'connected'
  | 'reconnecting'
  | 'error';

export type SavedPlayer = { name: string; host: string };

// Player trouvé sur le réseau local par mDNS.
export type DiscoveredPlayer = { name: string; host: string };

// Codes touches Android TV Remote v2 (enum remote.RemoteKeyCode).
export const KeyCode = {
  HOME: 3,
  BACK: 4,
  DIGIT_0: 7,
  DPAD_UP: 19,
  DPAD_DOWN: 20,
  DPAD_LEFT: 21,
  DPAD_RIGHT: 22,
  DPAD_CENTER: 23,
  VOLUME_UP: 24,
  VOLUME_DOWN: 25,
  POWER: 26,
  MEDIA_PLAY_PAUSE: 85,
  MEDIA_REWIND: 89,
  MEDIA_FAST_FORWARD: 90,
  VOLUME_MUTE: 164,
  CHANNEL_UP: 166,
  CHANNEL_DOWN: 167,
} as const;

export const Commands = {
  power: KeyCode.POWER,
  home: KeyCode.HOME,
  back: KeyCode.BACK,
  dpadUp: KeyCode.DPAD_UP,
  dpadDown: KeyCode.DPAD_DOWN,
  dpadLeft: KeyCode.DPAD_LEFT,
  dpadRight: KeyCode.DPAD_RIGHT,
  ok: KeyCode.DPAD_CENTER,
  volumeUp: KeyCode.VOLUME_UP,
  volumeDown: KeyCode.VOLUME_DOWN,
  mute: KeyCode.VOLUME_MUTE,
  playPause: KeyCode.MEDIA_PLAY_PAUSE,
  rewind: KeyCode.MEDIA_REWIND,
  fastForward: KeyCode.MEDIA_FAST_FORWARD,
  channelUp: KeyCode.CHANNEL_UP,
  channelDown: KeyCode.CHANNEL_DOWN,
} as const;

export type Command = keyof typeof Commands;

export const APP_LINKS = {
  youtube: 'https://www.youtube.com',
  primeVideo: 'https://app.primevideo.com',
} as const;

export type Snapshot = {
  state: ConnectionState;
  poweredOn: boolean;
  host: string;
  players: SavedPlayer[];
  favorites: number[];
  alwaysOnTop: boolean;
};

// API exposée à l'interface par le preload (window.freebox).
export type FreeboxApi = {
  getSnapshot(): Promise<Snapshot>;
  onState(listener: (state: ConnectionState) => void): () => void;
  onPowered(listener: (poweredOn: boolean) => void): () => void;

  connect(host: string): Promise<void>;
  reconnect(): Promise<void>;
  // Oublie le certificat du Player courant et relance un appairage.
  repair(): Promise<void>;
  submitPairingCode(code: string): Promise<boolean>;

  press(command: Command): void;
  hold(command: Command, down: boolean): void;
  number(value: number): void;
  appLink(uri: string): void;

  // Recherche les Players sur le réseau local (quelques secondes).
  discoverPlayers(): Promise<DiscoveredPlayer[]>;
  savePlayer(name: string, host: string): Promise<SavedPlayer[]>;
  removePlayer(host: string): Promise<SavedPlayer[]>;
  toggleFavorite(channel: number): Promise<number[]>;
  setAlwaysOnTop(value: boolean): Promise<boolean>;
};
