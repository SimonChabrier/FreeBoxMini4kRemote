import tls from 'node:tls';
import { EventEmitter } from 'node:events';
import { RemoteMessages, SystemInfo } from './messages';
import { FrameReader } from './framing';
import { Certificate } from './certificate';

// Reconnexion automatique avec délai croissant (1 s, 2 s, 4 s… 15 s max)
// tant que le Player reste injoignable (veille profonde, redémarrage…).
const RECONNECT_MIN_DELAY_MS = 1000;
const RECONNECT_MAX_DELAY_MS = 15000;
// Le Player envoie un ping toutes les 5 s : sans nouvelles pendant 10 s, la
// connexion est considérée comme morte.
const IDLE_TIMEOUT_MS = 10000;

export class RemoteManager extends EventEmitter {
  private client: tls.TLSSocket | null = null;
  private readonly messages: RemoteMessages;
  private readonly frames = new FrameReader();
  private lastError: NodeJS.ErrnoException | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private reconnectAttempts = 0;
  // Une fois arrêté, plus aucune reconnexion automatique : la lib d'origine
  // pouvait relancer une connexion "zombie" si stop() tombait pendant le délai
  // de reconnexion.
  private disposed = false;

  constructor(
    private readonly host: string,
    private readonly port: number,
    private readonly certs: Certificate,
    systeminfo: SystemInfo,
  ) {
    super();
    this.messages = new RemoteMessages(systeminfo);
  }

  start(): Promise<boolean> {
    return new Promise((resolve, reject) => {
      if (this.disposed) {
        resolve(false);
        return;
      }
      this.lastError = null;
      this.frames.reset();
      const client = tls.connect({
        host: this.host,
        port: this.port,
        key: this.certs.key,
        cert: this.certs.cert,
        rejectUnauthorized: false,
      });
      this.client = client;
      let ready = false;
      client.setTimeout(IDLE_TIMEOUT_MS);

      client.on('timeout', () => client.destroy());
      client.on('secureConnect', () => resolve(true));
      client.on('data', (data: Buffer) => {
        for (const frame of this.frames.push(data)) {
          if (this.handleMessage(client, frame) === 'ready') {
            ready = true;
            this.reconnectAttempts = 0;
          }
        }
      });
      client.on('error', error => {
        console.warn(`[remote ${this.host}]`, error.message);
        this.lastError = error;
      });
      client.on('close', hadError => {
        if (this.client === client) this.client = null;
        if (this.disposed) return;

        const code = this.lastError?.code;
        if (hadError) reject(new Error(code ?? 'Remote connection failed'));

        if (hadError && code === 'ECONNRESET' && !ready) {
          // Connexion coupée par le Player avant même d'être prête : il refuse
          // notre certificat (appairage révoqué côté TV). Une coupure après
          // 'ready' (TV redémarrée, Wi-Fi…) déclenche au contraire une
          // reconnexion, contrairement à la lib d'origine.
          this.emit('unpaired');
        } else {
          this.emit('reconnecting');
          this.scheduleReconnect();
        }
      });
    });
  }

  private scheduleReconnect() {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    const delay = Math.min(RECONNECT_MIN_DELAY_MS * 2 ** this.reconnectAttempts, RECONNECT_MAX_DELAY_MS);
    this.reconnectAttempts++;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.start().catch(() => undefined);
    }, delay);
  }

  private handleMessage(client: tls.TLSSocket, frame: Buffer): 'ready' | void {
    const message = this.messages.parse(frame);
    if (message.remoteConfigure) {
      client.write(this.messages.createRemoteConfigure());
      this.emit('ready');
      return 'ready';
    } else if (message.remoteSetActive) {
      client.write(this.messages.createRemoteSetActive(622));
    } else if (message.remotePingRequest) {
      client.write(this.messages.createRemotePingResponse(message.remotePingRequest.val1));
    } else if (message.remoteImeKeyInject) {
      this.emit('current_app', message.remoteImeKeyInject.appInfo?.appPackage);
    } else if (message.remoteStart) {
      this.emit('powered', Boolean(message.remoteStart.started));
    } else if (message.remoteSetVolumeLevel) {
      this.emit('volume', {
        level: message.remoteSetVolumeLevel.volumeLevel,
        maximum: message.remoteSetVolumeLevel.volumeMax,
        muted: message.remoteSetVolumeLevel.volumeMuted,
      });
    } else if (message.remoteError) {
      this.emit('remote_error', message.remoteError);
    }
  }

  private write(payload: Uint8Array) {
    const client = this.client;
    if (!client || client.destroyed || !client.writable) {
      throw new Error('Socket is closed');
    }
    client.write(payload);
  }

  sendKey(keyCode: number, direction: number) {
    this.write(this.messages.createRemoteKeyInject(direction, keyCode));
  }

  sendAppLink(appLink: string) {
    this.write(this.messages.createRemoteAppLinkLaunchRequest(appLink));
  }

  stop() {
    this.disposed = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    this.client?.destroy();
    this.client = null;
    this.removeAllListeners();
  }
}
