import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import type { ConnectionState, FreeboxApi } from '../shared/types';

function subscribe<T>(channel: string, listener: (value: T) => void): () => void {
  const handler = (_event: IpcRendererEvent, value: T) => listener(value);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

const api: FreeboxApi = {
  getSnapshot: () => ipcRenderer.invoke('freebox:snapshot'),
  onState: listener => subscribe<ConnectionState>('freebox:state', listener),
  onPowered: listener => subscribe<boolean>('freebox:powered', listener),

  connect: host => ipcRenderer.invoke('freebox:connect', host),
  reconnect: () => ipcRenderer.invoke('freebox:reconnect'),
  repair: () => ipcRenderer.invoke('freebox:repair'),
  submitPairingCode: code => ipcRenderer.invoke('freebox:pairing-code', code),

  press: command => ipcRenderer.send('freebox:press', command),
  hold: (command, down) => ipcRenderer.send('freebox:hold', command, down),
  number: value => ipcRenderer.send('freebox:number', value),
  appLink: uri => ipcRenderer.send('freebox:app-link', uri),

  discoverPlayers: () => ipcRenderer.invoke('freebox:discover'),
  savePlayer: (name, host) => ipcRenderer.invoke('freebox:save-player', name, host),
  removePlayer: host => ipcRenderer.invoke('freebox:remove-player', host),
  toggleFavorite: channel => ipcRenderer.invoke('freebox:toggle-favorite', channel),
  setAlwaysOnTop: value => ipcRenderer.invoke('freebox:always-on-top', value),
};

contextBridge.exposeInMainWorld('freebox', api);
