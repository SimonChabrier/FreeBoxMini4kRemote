// État de l'interface, alimenté par le process principal. Remplace les
// services/hooks mobiles (useConnection, usePoweredOn, useFavorites).
import { useSyncExternalStore } from 'react';
import type { Command, Snapshot } from '../../shared/types';

const api = window.freebox;

let snapshot: Snapshot;
const listeners = new Set<() => void>();

function set(patch: Partial<Snapshot>) {
  snapshot = { ...snapshot, ...patch };
  listeners.forEach(listener => listener());
}

export async function initStore() {
  snapshot = await api.getSnapshot();
  api.onState(state => set({ state }));
  api.onPowered(poweredOn => set({ poweredOn }));
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSnapshot(): Snapshot {
  return useSyncExternalStore(subscribe, () => snapshot);
}

// Petit retour visuel quand une commande part du clavier : le bouton
// correspondant s'allume brièvement comme s'il avait été cliqué.
const flashListeners = new Set<(command: Command) => void>();

export function flash(command: Command) {
  flashListeners.forEach(listener => listener(command));
}

export function onFlash(listener: (command: Command) => void) {
  flashListeners.add(listener);
  return () => {
    flashListeners.delete(listener);
  };
}

export const actions = {
  press: (command: Command) => api.press(command),
  hold: (command: Command, down: boolean) => api.hold(command, down),
  number: (value: number) => api.number(value),
  appLink: (uri: string) => api.appLink(uri),
  submitPairingCode: (code: string) => api.submitPairingCode(code),
  reconnect: () => api.reconnect(),
  repair: () => api.repair(),
  discoverPlayers: () => api.discoverPlayers(),
  async connect(host: string) {
    set({ host });
    await api.connect(host);
  },
  async savePlayer(name: string, host: string) {
    set({ players: await api.savePlayer(name, host) });
  },
  async removePlayer(host: string) {
    set({ players: await api.removePlayer(host) });
  },
  async toggleFavorite(channel: number) {
    set({ favorites: await api.toggleFavorite(channel) });
  },
  async setAlwaysOnTop(value: boolean) {
    set({ alwaysOnTop: await api.setAlwaysOnTop(value) });
  },
};
