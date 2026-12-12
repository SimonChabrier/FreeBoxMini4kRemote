// Test de bout en bout du protocole sans vrai Player : simule un appareil
// Android TV (serveurs TLS d'appairage et de commande) en local, puis vérifie
// appairage, mauvais code, ready, état d'allumage, envoi de touches, découpage
// de messages groupés/fragmentés et arrêt propre sans reconnexion fantôme.
//
//   npm run test:protocol
//
// Avec --serve, il écoute sur les vrais ports (6467/6466) et reste lancé :
// ajoutez le Player 127.0.0.1 dans l'app pour tester l'interface sans TV.
//
//   npm run fake-player
import net from 'node:net';
import tls from 'node:tls';
import assert from 'node:assert/strict';
import forge from 'node-forge';
import protobufjs from 'protobufjs';
import { AndroidRemote, RemoteDirection } from '../src/main/androidtv';
import { generateCertificate } from '../src/main/androidtv/certificate';
import { FrameReader } from '../src/main/androidtv/framing';
import pairingProto from '../src/main/androidtv/pairingmessage.proto';
import remoteProto from '../src/main/androidtv/remotemessage.proto';
import { KeyCode } from '../src/shared/types';

const SERVE = process.argv.includes('--serve');
const PAIRING_PORT = SERVE ? 6467 : 16467;
const REMOTE_PORT = SERVE ? 6466 : 16466;
const OK = 200;

const Pairing = protobufjs.parse(pairingProto).root.lookupType('pairing.PairingMessage');
const Remote = protobufjs.parse(remoteProto).root.lookupType('remote.RemoteMessage');
const encodePairing = (payload: object) =>
  Pairing.encodeDelimited(Pairing.create({ ...payload, status: OK, protocolVersion: 2 })).finish();
const encodeRemote = (payload: object) => Remote.encodeDelimited(Remote.create(payload)).finish();

const serverCert = generateCertificate('FakePlayer');
const received: { keyCode: number; direction: number }[] = [];
let expectedCode = '';
let remoteConnections = 0;
let rejectRemote = false; // simule un Player qui a révoqué l'appairage
const remoteSockets = new Set<net.Socket>(); // sockets TCP brutes, pour simuler une coupure (RST)

function secretFor(socket: tls.TLSSocket, suffix: string) {
  const client = socket.getPeerCertificate();
  const server = socket.getCertificate() as tls.PeerCertificate;
  const sha = forge.md.sha256.create();
  sha.update(forge.util.hexToBytes(client.modulus), 'raw');
  sha.update(forge.util.hexToBytes('0' + client.exponent.slice(2)), 'raw');
  sha.update(forge.util.hexToBytes(server.modulus), 'raw');
  sha.update(forge.util.hexToBytes('0' + server.exponent.slice(2)), 'raw');
  sha.update(forge.util.hexToBytes(suffix), 'raw');
  return Buffer.from(sha.digest().getBytes(), 'binary');
}

const pairingServer = tls.createServer(
  { key: serverCert.key, cert: serverCert.cert, requestCert: true, rejectUnauthorized: false },
  socket => {
    const frames = new FrameReader();
    socket.on('data', data => {
      for (const frame of frames.push(data)) {
        const message = Pairing.decodeDelimited(frame) as any; // eslint-disable-line @typescript-eslint/no-explicit-any
        if (message.pairingRequest) {
          socket.write(encodePairing({ pairingRequestAck: { serverName: 'Fake' } }));
        } else if (message.pairingOption) {
          socket.write(encodePairing({ pairingOption: { preferredRole: 1, inputEncodings: [{ type: 3, symbolLength: 6 }] } }));
        } else if (message.pairingConfiguration) {
          // Code "affiché sur la TV" : octet de contrôle + 4 caractères.
          // L'octet de contrôle est choisi >= 0x80 pour couvrir le cas où la
          // lib d'origine comparait un octet signé à un octet non signé.
          let suffix = '';
          do {
            suffix = forge.util.bytesToHex(forge.random.getBytesSync(2)).toUpperCase();
          } while (secretFor(socket, suffix)[0] < 0x80);
          expectedCode = secretFor(socket, suffix)[0].toString(16).toUpperCase().padStart(2, '0') + suffix;
          if (SERVE) console.log('Code affiché sur la « TV » :', expectedCode);
          socket.write(encodePairing({ pairingConfigurationAck: {} }));
        } else if (message.pairingSecret) {
          const expected = secretFor(socket, expectedCode.slice(2));
          assert.deepEqual(Buffer.from(message.pairingSecret.secret), expected, 'secret d’appairage');
          socket.write(encodePairing({ pairingSecretAck: { secret: expected } }));
          socket.end();
        }
      }
    });
    socket.on('error', () => undefined);
  },
);

const remoteServer = tls.createServer(
  { key: serverCert.key, cert: serverCert.cert, requestCert: true, rejectUnauthorized: false },
  socket => {
    remoteConnections++;
    const frames = new FrameReader();
    // Deux messages dans un même paquet TCP (la lib d'origine les perdait).
    socket.write(
      Buffer.concat([
        encodeRemote({ remoteConfigure: { code1: 622, deviceInfo: { model: 'Fake', vendor: 'Test' } } }),
        encodeRemote({ remoteStart: { started: true } }),
      ]),
    );
    // Un message coupé en deux paquets.
    const ping = encodeRemote({ remotePingRequest: { val1: 42 } });
    setTimeout(() => socket.write(ping.subarray(0, 1)), 50);
    setTimeout(() => socket.write(ping.subarray(1)), 100);
    // Comme un vrai Player : un ping toutes les 5 s maintient la connexion.
    const keepAlive = setInterval(() => socket.write(encodeRemote({ remotePingRequest: { val1: 42 } })), 5000);
    socket.on('close', () => clearInterval(keepAlive));
    socket.on('data', data => {
      for (const frame of frames.push(data)) {
        const message = Remote.decodeDelimited(frame) as any; // eslint-disable-line @typescript-eslint/no-explicit-any
        if (message.remoteKeyInject) {
          received.push(message.remoteKeyInject);
          if (SERVE) console.log('Touche', message.remoteKeyInject.keyCode, 'direction', message.remoteKeyInject.direction);
        }
        if (message.remoteAppLinkLaunchRequest && SERVE) console.log('Lien', message.remoteAppLinkLaunchRequest.appLink);
        if (message.remotePingResponse) socket.emit('ping-ok', message.remotePingResponse.val1);
      }
    });
    socket.on('ping-ok', (val: number) => assert.equal(val, 42));
    socket.on('error', () => undefined);
  },
);

// Le TLS passe par un serveur TCP brut pour pouvoir couper une connexion
// avec un RST, comme le ferait un vrai Player.
const remoteRaw = net.createServer(raw => {
  if (rejectRemote) {
    raw.resetAndDestroy();
    return;
  }
  remoteSockets.add(raw);
  raw.on('close', () => remoteSockets.delete(raw));
  raw.on('error', () => undefined);
  remoteServer.emit('connection', raw);
});

function once<T = unknown>(emitter: AndroidRemote, event: string, timeoutMs = 8000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout en attendant '${event}'`)), timeoutMs);
    emitter.once(event, (value: T) => {
      clearTimeout(timer);
      resolve(value);
    });
  });
}

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

async function main() {
  await new Promise<void>(r => pairingServer.listen(PAIRING_PORT, '127.0.0.1', r));
  await new Promise<void>(r => remoteRaw.listen(REMOTE_PORT, '127.0.0.1', r));

  const options = {
    pairingPort: PAIRING_PORT,
    remotePort: REMOTE_PORT,
    serviceName: 'FreeboxRemote',
    systeminfo: { manufacturer: 'Freebox', model: 'Test' },
  };

  // 1. Appairage complet
  const remote = new AndroidRemote('127.0.0.1', options);
  remote.on('error', () => undefined);
  const secret = once(remote, 'secret');
  const paired = once(remote, 'paired');
  const ready = once(remote, 'ready');
  const powered = once<boolean>(remote, 'powered');
  const started = remote.start();
  await secret;
  console.log('✓ secret reçu, code attendu', expectedCode);

  const wrong = (expectedCode[0] === 'A' ? 'B' : 'A') + expectedCode.slice(1);
  assert.equal(remote.sendPairingCode(wrong), false, 'un mauvais code est refusé');
  assert.equal(remote.sendPairingCode('xyz'), false, 'un code mal formé est refusé');
  console.log('✓ mauvais code refusé sans couper l’appairage');

  assert.equal(remote.sendPairingCode(expectedCode.toLowerCase()), true, 'le bon code est accepté');
  await paired;
  console.log('✓ appairage terminé, certificat émis');
  assert.equal(await started, true);
  await ready;
  console.log('✓ connexion de commande prête (messages groupés décodés)');
  assert.equal(await powered, true);
  console.log('✓ état d’allumage reçu');

  // 2. Commandes
  remote.sendKey(KeyCode.DPAD_UP, RemoteDirection.SHORT);
  remote.sendKey(KeyCode.MEDIA_FAST_FORWARD, RemoteDirection.START_LONG);
  remote.sendKey(KeyCode.MEDIA_FAST_FORWARD, RemoteDirection.END_LONG);
  await wait(300);
  assert.deepEqual(
    received.map(r => [r.keyCode, r.direction]),
    [
      [KeyCode.DPAD_UP, RemoteDirection.SHORT],
      [KeyCode.MEDIA_FAST_FORWARD, RemoteDirection.START_LONG],
      [KeyCode.MEDIA_FAST_FORWARD, RemoteDirection.END_LONG],
    ],
  );
  console.log('✓ touches reçues par le Player (appui simple et appui long)');

  // 3. Reconnexion silencieuse avec le certificat conservé
  const cert = remote.getCertificate();
  remote.stop();
  const before = remoteConnections;
  await wait(2500);
  assert.equal(remoteConnections, before, 'aucune reconnexion après stop()');
  console.log('✓ stop() ne relance pas de connexion');

  const again = new AndroidRemote('127.0.0.1', { ...options, cert });
  again.on('error', () => undefined);
  let secretAgain = false;
  again.on('secret', () => (secretAgain = true));
  const readyAgain = once(again, 'ready');
  await again.start();
  await readyAgain;
  assert.equal(secretAgain, false, 'pas de nouvel appairage');
  console.log('✓ reconnexion avec le certificat enregistré, sans appairage');

  // 4. Coupure brutale après 'ready' (TV redémarrée) : reconnexion auto
  const reconnecting = once(again, 'reconnecting');
  const readyAfterDrop = once(again, 'ready');
  remoteSockets.forEach(s => s.resetAndDestroy());
  await reconnecting;
  await readyAfterDrop;
  console.log('✓ coupure après connexion : reconnexion automatique');
  again.stop();

  // 5. Le Player refuse la connexion avant 'ready' : appairage révoqué
  rejectRemote = true;
  const revoked = new AndroidRemote('127.0.0.1', { ...options, cert });
  revoked.on('error', () => undefined);
  const unpaired = once(revoked, 'unpaired');
  await revoked.start().catch(() => undefined);
  await unpaired;
  console.log('✓ refus avant connexion : appairage signalé comme révoqué');
  revoked.stop();
  rejectRemote = false;

  // 6. Player injoignable pendant l'appairage
  const unreachable = new AndroidRemote('127.0.0.1', { ...options, pairingPort: 1 });
  unreachable.on('error', () => undefined);
  await assert.rejects(unreachable.start());
  console.log('✓ Player injoignable : start() échoue proprement');

  pairingServer.close();
  remoteRaw.close();
  console.log('\nTous les tests du protocole passent.');
  process.exit(0);
}

if (SERVE) {
  pairingServer.listen(PAIRING_PORT, '127.0.0.1');
  remoteRaw.listen(REMOTE_PORT, '127.0.0.1');
  console.log(`Faux Player prêt sur 127.0.0.1 (ports ${PAIRING_PORT}/${REMOTE_PORT})`);
} else main().catch(error => {
  console.error('ÉCHEC :', error);
  process.exit(1);
});
