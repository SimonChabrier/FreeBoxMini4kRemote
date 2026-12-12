import tls from 'node:tls';
import { EventEmitter } from 'node:events';
import forge from 'node-forge';
import { PairingMessages, SystemInfo } from './messages';
import { FrameReader } from './framing';
import { Certificate } from './certificate';

function hexToSignedBytes(hex: string): number[] {
  const bytes: number[] = [];
  for (let i = 0; i < hex.length; i += 2) {
    let byte = parseInt(hex.substring(i, i + 2), 16);
    if (byte > 127) byte -= 256;
    bytes.push(byte);
  }
  return bytes;
}

// Le Player affiche un code hexadécimal à 6 caractères. Les 2 premiers servent
// de contrôle, les 4 suivants entrent dans le secret envoyé au Player avec les
// modulus/exposants des deux certificats.
export class PairingManager extends EventEmitter {
  private client: tls.TLSSocket | null = null;
  private readonly messages: PairingMessages;
  private readonly frames = new FrameReader();
  private cancelled = false;

  constructor(
    private readonly host: string,
    private readonly port: number,
    private readonly certs: Certificate,
    private readonly serviceName: string,
    systeminfo: SystemInfo,
  ) {
    super();
    this.messages = new PairingMessages(systeminfo);
  }

  sendCode(code: string): boolean {
    const client = this.client;
    if (!client) return false;
    const normalized = code.trim().toUpperCase();
    if (!/^[0-9A-F]{6}$/.test(normalized)) return false;

    const clientCert = client.getCertificate() as tls.PeerCertificate | null;
    const serverCert = client.getPeerCertificate();
    if (!clientCert?.modulus || !clientCert.exponent || !serverCert?.modulus || !serverCert.exponent) return false;

    const sha256 = forge.md.sha256.create();
    sha256.update(forge.util.hexToBytes(clientCert.modulus), 'raw');
    sha256.update(forge.util.hexToBytes('0' + clientCert.exponent.slice(2)), 'raw');
    sha256.update(forge.util.hexToBytes(serverCert.modulus), 'raw');
    sha256.update(forge.util.hexToBytes('0' + serverCert.exponent.slice(2)), 'raw');
    sha256.update(forge.util.hexToBytes(normalized.slice(2)), 'raw');

    const hash = Array.from(sha256.digest().getBytes(), c => c.charCodeAt(0) & 0xff);
    const check = hexToSignedBytes(normalized)[0] & 0xff;
    if (hash[0] !== check) {
      // Contrairement à la lib d'origine, un mauvais code ne coupe pas la
      // session d'appairage : le code reste affiché sur la TV et l'utilisateur
      // peut corriger sa saisie.
      return false;
    }
    client.write(this.messages.createPairingSecret(hash));
    return true;
  }

  cancel(): void {
    this.cancelled = true;
    this.client?.destroy();
  }

  start(): Promise<boolean> {
    return new Promise((resolve, reject) => {
      this.cancelled = false;
      this.frames.reset();
      const client = tls.connect({
        host: this.host,
        port: this.port,
        key: this.certs.key,
        cert: this.certs.cert,
        rejectUnauthorized: false,
      });
      this.client = client;

      client.on('secureConnect', () => {
        client.write(this.messages.createPairingRequest(this.serviceName));
      });

      client.on('data', (data: Buffer) => {
        for (const frame of this.frames.push(data)) {
          const message = this.messages.parse(frame);
          if (message.status !== this.messages.Status.STATUS_OK) {
            client.destroy(new Error(`Pairing status ${message.status}`));
            return;
          }
          if (message.pairingRequestAck) {
            client.write(this.messages.createPairingOption());
          } else if (message.pairingOption) {
            client.write(this.messages.createPairingConfiguration());
          } else if (message.pairingConfigurationAck) {
            this.emit('secret');
          } else if (message.pairingSecretAck) {
            client.destroy();
          }
        }
      });

      client.on('error', error => {
        console.warn(`[pairing ${this.host}]`, error.message);
      });

      client.on('close', hadError => {
        this.client = null;
        if (hadError || this.cancelled) {
          reject(new Error(this.cancelled ? 'Pairing cancelled' : 'Pairing failed'));
        } else {
          resolve(true);
        }
      });
    });
  }
}
