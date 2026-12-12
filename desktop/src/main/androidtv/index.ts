// Portage Node/Electron de react-native-androidtv-remote (lui-même dérivé de
// androidtv-remote, MIT, voir LICENSE) : même protocole Android TV Remote v2,
// mais avec le TLS natif de Node à la place de react-native-tcp-socket.
import { EventEmitter } from 'node:events';
import { Certificate, generateCertificate } from './certificate';
import { PairingManager } from './pairing';
import { RemoteManager } from './remote';
import { SystemInfo } from './messages';

export type { Certificate } from './certificate';

export type AndroidRemoteOptions = {
  pairingPort: number;
  remotePort: number;
  serviceName: string;
  systeminfo: SystemInfo;
  cert?: Certificate;
};

export const RemoteDirection = {
  START_LONG: 1,
  END_LONG: 2,
  SHORT: 3,
} as const;

// Événements émis : 'secret', 'paired', 'ready', 'powered', 'volume', 'current_app',
// 'unpaired', 'reconnecting', 'error'.
export class AndroidRemote extends EventEmitter {
  private cert: Certificate | undefined;
  private pairingManager: PairingManager | null = null;
  private remoteManager: RemoteManager | null = null;
  private stopped = false;

  constructor(
    private readonly host: string,
    private readonly options: AndroidRemoteOptions,
  ) {
    super();
    this.cert = options.cert;
  }

  // Résout à true quand la connexion de commande est établie. Si aucun
  // certificat n'est fourni, un appairage a lieu d'abord ('secret' est émis
  // quand le Player affiche le code à saisir via sendPairingCode).
  async start(): Promise<boolean> {
    if (!this.cert) {
      this.cert = generateCertificate(this.options.serviceName);
      const pairing = new PairingManager(
        this.host,
        this.options.pairingPort,
        this.cert,
        this.options.serviceName,
        this.options.systeminfo,
      );
      this.pairingManager = pairing;
      pairing.on('secret', () => this.emit('secret'));
      try {
        await pairing.start();
      } finally {
        this.pairingManager = null;
      }
      // Appairage réussi : le certificat est désormais reconnu par le Player,
      // il doit être conservé même si la connexion de commande échoue ensuite.
      this.emit('paired', this.cert);
      // Le Player a besoin d'un court instant après l'appairage avant
      // d'accepter la connexion de commande.
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    if (this.stopped) return false;

    const remote = new RemoteManager(this.host, this.options.remotePort, this.cert, this.options.systeminfo);
    this.remoteManager = remote;
    for (const event of ['ready', 'powered', 'volume', 'current_app', 'unpaired', 'reconnecting']) {
      remote.on(event, (...args) => this.emit(event, ...args));
    }
    remote.on('remote_error', error => this.emit('error', error));
    return remote.start();
  }

  sendPairingCode(code: string): boolean {
    return this.pairingManager?.sendCode(code) ?? false;
  }

  sendKey(keyCode: number, direction: number) {
    if (!this.remoteManager) throw new Error('Socket is closed');
    this.remoteManager.sendKey(keyCode, direction);
  }

  sendAppLink(appLink: string) {
    if (!this.remoteManager) throw new Error('Socket is closed');
    this.remoteManager.sendAppLink(appLink);
  }

  getCertificate(): Certificate | undefined {
    return this.cert;
  }

  stop() {
    this.stopped = true;
    this.pairingManager?.cancel();
    this.pairingManager = null;
    this.remoteManager?.stop();
    this.remoteManager = null;
    this.removeAllListeners();
  }
}
