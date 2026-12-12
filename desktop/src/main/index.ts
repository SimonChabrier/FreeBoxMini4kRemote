import { app, BrowserWindow, ipcMain, screen, shell } from 'electron';
import path from 'node:path';
import { Connection } from './connection';
import { discoverPlayers } from './discovery';
import { getSettings, updateSettings } from './store';
import { Commands, type Command, type Snapshot } from '../shared/types';

let mainWindow: BrowserWindow | null = null;

const connection = new Connection({
  onState: state => mainWindow?.webContents.send('freebox:state', state),
  onPowered: poweredOn => mainWindow?.webContents.send('freebox:powered', poweredOn),
});

function isCommand(value: unknown): value is Command {
  return typeof value === 'string' && Object.hasOwn(Commands, value);
}

function createWindow() {
  const { alwaysOnTop, bounds: savedBounds } = getSettings();
  // Position mémorisée ignorée si elle n'est plus sur un écran (ex: écran
  // secondaire débranché).
  const bounds = savedBounds && screen.getAllDisplays().some(({ workArea: a }) =>
    savedBounds.x >= a.x && savedBounds.y >= a.y && savedBounds.x < a.x + a.width - 50 && savedBounds.y < a.y + a.height - 50)
    ? savedBounds
    : undefined;
  mainWindow = new BrowserWindow({
    width: 380,
    height: 700,
    minWidth: 360,
    minHeight: 560,
    x: bounds?.x,
    y: bounds?.y,
    useContentSize: true,
    alwaysOnTop,
    backgroundColor: '#0b0b0f',
    autoHideMenuBar: true,
    title: 'Freebox Remote',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });

  mainWindow.once('ready-to-show', () => mainWindow?.show());
  mainWindow.on('moved', () => {
    if (!mainWindow) return;
    const [x, y] = mainWindow.getPosition();
    updateSettings({ bounds: { x, y } });
  });
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // Aucun lien ne doit ouvrir de fenêtre Electron : on passe par le navigateur.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });

  if (process.env.ELECTRON_RENDERER_URL) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  }
}

function registerIpc() {
  ipcMain.handle('freebox:snapshot', (): Snapshot => {
    const settings = getSettings();
    return {
      state: connection.getState(),
      poweredOn: connection.getPoweredOn(),
      host: settings.host,
      players: settings.players,
      favorites: settings.favorites,
      alwaysOnTop: settings.alwaysOnTop,
    };
  });

  ipcMain.handle('freebox:connect', (_event, host: unknown) => {
    if (typeof host === 'string' && host.trim()) connection.connect(host.trim());
  });
  ipcMain.handle('freebox:reconnect', () => {
    connection.connect();
  });
  ipcMain.handle('freebox:repair', () => {
    connection.repair();
  });
  ipcMain.handle('freebox:pairing-code', (_event, code: unknown) =>
    typeof code === 'string' ? connection.submitPairingCode(code) : false,
  );

  ipcMain.on('freebox:press', (_event, command: unknown) => {
    if (isCommand(command)) connection.press(command);
  });
  ipcMain.on('freebox:hold', (_event, command: unknown, down: unknown) => {
    if (isCommand(command)) connection.hold(command, Boolean(down));
  });
  ipcMain.on('freebox:number', (_event, value: unknown) => {
    if (typeof value === 'number' && Number.isFinite(value)) connection.number(value);
  });
  ipcMain.on('freebox:app-link', (_event, uri: unknown) => {
    if (typeof uri === 'string' && uri.startsWith('https://')) connection.appLink(uri);
  });

  ipcMain.handle('freebox:discover', () => discoverPlayers());
  ipcMain.handle('freebox:save-player', (_event, name: unknown, host: unknown) => {
    if (typeof host !== 'string' || !host.trim()) return getSettings().players;
    const trimmedHost = host.trim();
    const trimmedName = (typeof name === 'string' && name.trim()) || trimmedHost;
    const players = [...getSettings().players.filter(p => p.host !== trimmedHost), { name: trimmedName, host: trimmedHost }];
    return updateSettings({ players }).players;
  });
  ipcMain.handle('freebox:remove-player', (_event, host: unknown) => {
    const players = getSettings().players.filter(p => p.host !== host);
    if (typeof host === 'string') connection.forgetPlayer(host);
    return updateSettings({ players }).players;
  });
  ipcMain.handle('freebox:toggle-favorite', (_event, channel: unknown) => {
    const favorites = new Set(getSettings().favorites);
    if (typeof channel === 'number') {
      if (favorites.has(channel)) favorites.delete(channel);
      else favorites.add(channel);
    }
    return updateSettings({ favorites: [...favorites].sort((a, b) => a - b) }).favorites;
  });
  ipcMain.handle('freebox:always-on-top', (_event, value: unknown) => {
    const alwaysOnTop = Boolean(value);
    mainWindow?.setAlwaysOnTop(alwaysOnTop);
    return updateSettings({ alwaysOnTop }).alwaysOnTop;
  });
}

// Une seule instance : relancer l'app ramène la fenêtre existante.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    registerIpc();
    createWindow();
    // Pas encore de Player enregistré : l'interface ouvre les réglages.
    if (getSettings().players.length > 0) connection.connect();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    connection.disconnect();
    app.quit();
  });
}
