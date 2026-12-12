// Équivalent desktop de AuthService + RemoteService de l'app mobile : gère la
// connexion au Player (appairage, reconnexion, état d'allumage) et l'envoi
// des commandes. Tourne dans le process principal, l'interface lui parle par IPC.
import { AndroidRemote, Certificate, RemoteDirection } from './androidtv';
import { Command, Commands, ConnectionState, KeyCode } from '../shared/types';
import { deleteCertificate, getSettings, loadCertificate, saveCertificate, updateSettings } from './store';

const PAIRING_PORT = 6467;
const REMOTE_PORT = 6466;
const SERVICE_NAME = 'FreeboxRemote';

// Délai entre deux chiffres d'un même nombre, pour que le Player les traite
// comme une seule saisie de chaîne (ex: "1" puis "5" pour la chaîne 15).
const DIGIT_SEQUENCE_DELAY_MS = 150;

type Listeners = {
  onState: (state: ConnectionState) => void;
  onPowered: (poweredOn: boolean) => void;
};

export class Connection {
  private remote: AndroidRemote | null = null;
  private state: ConnectionState = 'disconnected';
  private poweredOn = false;

  constructor(private readonly listeners: Listeners) {}

  getState() {
    return this.state;
  }

  getPoweredOn() {
    return this.poweredOn;
  }

  getHost() {
    return getSettings().host;
  }

  private setState(next: ConnectionState) {
    this.state = next;
    this.listeners.onState(next);
  }

  private setPoweredOn(next: boolean) {
    this.poweredOn = next;
    this.listeners.onPowered(next);
  }

  async connect(host = this.getHost()): Promise<void> {
    this.stopRemote();
    if (host !== this.getHost()) updateSettings({ host });
    this.setState('connecting');

    const remote = new AndroidRemote(host, {
      pairingPort: PAIRING_PORT,
      remotePort: REMOTE_PORT,
      serviceName: SERVICE_NAME,
      systeminfo: { manufacturer: 'Freebox', model: 'Player Mini 4K Remote (PC)' },
      cert: loadCertificate(host),
    });
    this.remote = remote;
    // Ignore les événements d'une connexion qu'on a déjà remplacée.
    const current = () => this.remote === remote;

    remote.on('secret', () => current() && this.setState('pairing_required'));
    remote.on('paired', (cert: Certificate) => saveCertificate(host, cert));
    remote.on('ready', () => current() && this.setState('connected'));
    remote.on('reconnecting', () => current() && this.setState('reconnecting'));
    remote.on('powered', (powered: boolean) => current() && this.setPoweredOn(powered));
    // Le Player refuse notre certificat : l'interface propose de réappairer.
    remote.on('unpaired', () => {
      if (!current()) return;
      this.setState('error');
      this.setPoweredOn(false);
    });
    remote.on('error', error => console.warn('AndroidRemote error', error));

    try {
      await remote.start();
    } catch (error) {
      console.warn('Connexion impossible', error);
      // Une erreur de la connexion de commande déclenche déjà une
      // reconnexion automatique ('reconnecting') : seul l'échec de
      // l'appairage ou de la première tentative est affiché comme une erreur.
      if (current() && (this.state === 'connecting' || this.state === 'pairing_required')) {
        this.setState('error');
      }
    }
  }

  // Oublie le certificat du Player courant et relance un appairage.
  async repair(): Promise<void> {
    deleteCertificate(this.getHost());
    await this.connect();
  }

  submitPairingCode(code: string): boolean {
    return this.remote?.sendPairingCode(code) ?? false;
  }

  forgetPlayer(host: string) {
    deleteCertificate(host);
    if (host === this.getHost()) this.disconnect();
  }

  private stopRemote() {
    this.remote?.stop();
    this.remote = null;
  }

  disconnect() {
    this.stopRemote();
    this.setState('disconnected');
    this.setPoweredOn(false);
  }

  // La connexion peut être coupée alors que l'interface la croit active
  // (ex: "Socket is closed") : on n'arrête jamais l'app pour ça, on affiche
  // juste un état transitoire, la reconnexion automatique fait le reste.
  private safeSend(send: (remote: AndroidRemote) => void) {
    try {
      if (!this.remote) throw new Error('Not connected');
      send(this.remote);
    } catch (error) {
      console.warn('Commande non envoyée', error);
      if (this.state === 'connected') this.setState('reconnecting');
    }
  }

  private sendKey(keyCode: number, direction: number = RemoteDirection.SHORT) {
    this.safeSend(remote => remote.sendKey(keyCode, direction));
  }

  press(command: Command) {
    this.sendKey(Commands[command]);
  }

  // Boutons "maintenables" (dpad gauche/droite, avance/retour rapide) : on
  // signale le début et la fin de l'appui long, c'est le Player qui gère la
  // répétition/accélération tant que la touche reste enfoncée.
  hold(command: Command, down: boolean) {
    this.sendKey(Commands[command], down ? RemoteDirection.START_LONG : RemoteDirection.END_LONG);
  }

  number(value: number) {
    String(Math.trunc(Math.abs(value)))
      .split('')
      .map(Number)
      .forEach((digit, index) => {
        setTimeout(() => this.sendKey(KeyCode.DIGIT_0 + digit), index * DIGIT_SEQUENCE_DELAY_MS);
      });
  }

  appLink(uri: string) {
    this.safeSend(remote => remote.sendAppLink(uri));
  }
}
