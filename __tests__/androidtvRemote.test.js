/**
 * @jest-environment node
 */
/* eslint-env jest, node */

// Test de bout en bout de react-native-androidtv-remote tel que patché
// (patches/react-native-androidtv-remote+1.0.1.patch), contre un faux Player
// Android TV local. Le module natif react-native-tcp-socket est remplacé par le
// TLS de Node, en reproduisant son comportement Android : les erreurs arrivent
// sous forme de simple message texte, sans code.

const net = require('net');
const tls = require('tls');
const crypto = require('crypto');

jest.mock('react-native-tcp-socket', () => {
  const nodeTls = require('tls');
  return {
    __esModule: true,
    default: {
      connectTLS(options, callback) {
        const socket = nodeTls.connect(
          { host: options.host, port: options.port, key: options.key, cert: options.cert, rejectUnauthorized: false },
          callback,
        );
        const emit = socket.emit;
        socket.emit = function (event, ...args) {
          if (event === 'error') {
            const error = args[0];
            return emit.call(this, event, String((error && error.message) || error));
          }
          return emit.call(this, event, ...args);
        };
        return socket;
      },
    },
  };
});

// Remplace le modPow natif par celui de node-forge.
jest.mock('react-native-modpow', () => {
  const forge = require('node-forge');
  const BigInteger = forge.jsbn.BigInteger;
  const modPow = BigInteger.prototype.modPow;
  return {
    __esModule: true,
    default: ({ target, value, modifier }) =>
      modPow.call(new BigInteger(target, 16), new BigInteger(value, 16), new BigInteger(modifier, 16)).toString(16),
  };
});

const forge = require('node-forge');
const protobufjs = require('protobufjs');
const { AndroidRemote, RemoteKeyCode, RemoteDirection } = require('react-native-androidtv-remote');
const { FrameReader } = require('react-native-androidtv-remote/dist/framing.js');
const pairingProto = require('react-native-androidtv-remote/dist/pairing/pairingmessage.proto.js').default;
const remoteProto = require('react-native-androidtv-remote/dist/remote/remotemessage.proto.js').default;

jest.setTimeout(60000);

const Pairing = protobufjs.parse(pairingProto).root.lookupType('pairing.PairingMessage');
const Remote = protobufjs.parse(remoteProto).root.lookupType('remote.RemoteMessage');
const encodePairing = payload =>
  Pairing.encodeDelimited(Pairing.create({ ...payload, status: 200, protocolVersion: 2 })).finish();
const encodeRemote = payload => Remote.encodeDelimited(Remote.create(payload)).finish();
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

function serverCertificate() {
  const { privateKey: keyPem } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
  });
  const key = forge.pki.privateKeyFromPem(keyPem);
  const cert = forge.pki.createCertificate();
  cert.publicKey = forge.pki.setRsaPublicKey(key.n, key.e);
  cert.serialNumber = '01';
  cert.validity.notBefore = new Date(2020, 0, 1);
  cert.validity.notAfter = new Date(2099, 0, 1);
  cert.setSubject([{ name: 'commonName', value: 'FakePlayer' }]);
  cert.setIssuer([{ name: 'commonName', value: 'FakePlayer' }]);
  cert.sign(key, forge.md.sha256.create());
  return { key: keyPem, cert: forge.pki.certificateToPem(cert) };
}

// Secret d'appairage calculé côté Player à partir des deux certificats.
function secretFor(socket, suffix) {
  const client = socket.getPeerCertificate();
  const server = socket.getCertificate();
  const sha = forge.md.sha256.create();
  sha.update(forge.util.hexToBytes(client.modulus), 'raw');
  sha.update(forge.util.hexToBytes('0' + client.exponent.slice(2)), 'raw');
  sha.update(forge.util.hexToBytes(server.modulus), 'raw');
  sha.update(forge.util.hexToBytes('0' + server.exponent.slice(2)), 'raw');
  sha.update(forge.util.hexToBytes(suffix), 'raw');
  return Buffer.from(sha.digest().getBytes(), 'binary');
}

function once(emitter, event, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout en attendant '${event}'`)), timeoutMs);
    emitter.once(event, value => {
      clearTimeout(timer);
      resolve(value);
    });
  });
}

describe('react-native-androidtv-remote (patché)', () => {
  const certs = serverCertificate();
  const tlsOptions = { ...certs, requestCert: true, rejectUnauthorized: false };
  const received = [];
  const remoteSockets = new Set();
  let expectedCode = '';
  let rejectRemote = false;
  let remoteConnections = 0;
  let pairingServer;
  let remoteTls;
  let remoteRaw;
  let options;
  let pairedCert;

  beforeAll(async () => {
    pairingServer = tls.createServer(tlsOptions, socket => {
      const frames = new FrameReader();
      socket.on('error', () => undefined);
      socket.on('data', data => {
        for (const frame of frames.push(data)) {
          const message = Pairing.decodeDelimited(frame);
          if (message.pairingRequest) {
            socket.write(encodePairing({ pairingRequestAck: { serverName: 'Fake' } }));
          } else if (message.pairingOption) {
            socket.write(encodePairing({ pairingOption: { preferredRole: 1, inputEncodings: [{ type: 3, symbolLength: 6 }] } }));
          } else if (message.pairingConfiguration) {
            // Octet de contrôle >= 0x80 : le cas que la lib d'origine refusait.
            let suffix;
            do {
              suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
            } while (secretFor(socket, suffix)[0] < 0x80);
            expectedCode = secretFor(socket, suffix)[0].toString(16).toUpperCase() + suffix;
            socket.write(encodePairing({ pairingConfigurationAck: {} }));
          } else if (message.pairingSecret) {
            const expected = secretFor(socket, expectedCode.slice(2));
            if (Buffer.compare(Buffer.from(message.pairingSecret.secret), expected) === 0) {
              socket.write(encodePairing({ pairingSecretAck: { secret: expected } }));
            }
            socket.end();
          }
        }
      });
    });

    remoteTls = tls.createServer(tlsOptions, socket => {
      const frames = new FrameReader();
      socket.on('error', () => undefined);
      // Deux messages dans un même paquet, puis un message coupé en deux.
      socket.write(
        Buffer.concat([
          encodeRemote({ remoteConfigure: { code1: 622, deviceInfo: { model: 'Fake', vendor: 'Test' } } }),
          encodeRemote({ remoteStart: { started: true } }),
        ]),
      );
      const ping = encodeRemote({ remotePingRequest: { val1: 42 } });
      setTimeout(() => socket.write(ping.subarray(0, 1)), 50);
      setTimeout(() => socket.write(ping.subarray(1)), 100);
      const keepAlive = setInterval(() => socket.write(ping), 5000);
      socket.on('close', () => clearInterval(keepAlive));
      socket.on('data', data => {
        for (const frame of frames.push(data)) {
          const message = Remote.decodeDelimited(frame);
          if (message.remoteKeyInject) received.push([message.remoteKeyInject.keyCode, message.remoteKeyInject.direction]);
        }
      });
    });

    // TLS derrière un serveur TCP brut, pour simuler une coupure (RST).
    remoteRaw = net.createServer(raw => {
      remoteConnections++;
      raw.on('error', () => undefined);
      if (rejectRemote) {
        raw.resetAndDestroy();
        return;
      }
      remoteSockets.add(raw);
      raw.on('close', () => remoteSockets.delete(raw));
      remoteTls.emit('connection', raw);
    });

    await new Promise(resolve => pairingServer.listen(0, '127.0.0.1', resolve));
    await new Promise(resolve => remoteRaw.listen(0, '127.0.0.1', resolve));
    options = {
      pairing_port: pairingServer.address().port,
      remote_port: remoteRaw.address().port,
      service_name: 'FreeboxRemote',
      systeminfo: { manufacturer: 'Freebox', model: 'Test' },
    };
  });

  afterAll(() => {
    remoteSockets.forEach(socket => socket.destroy());
    pairingServer.close();
    remoteRaw.close();
  });

  test('appairage : un mauvais code est refusé sans couper la session, un code commençant par 80–FF est accepté', async () => {
    const remote = new AndroidRemote('127.0.0.1', options);
    const secret = once(remote, 'secret', 30000);
    const ready = once(remote, 'ready', 30000);
    const powered = once(remote, 'powered', 30000);
    const started = remote.start();
    await secret;

    const wrong = (expectedCode[0] === 'A' ? 'B' : 'A') + expectedCode.slice(1);
    expect(await remote.sendPairingCode(wrong)).toBe(false);
    expect(await remote.sendPairingCode('xyz')).toBe(false);
    expect(await remote.sendPairingCode(expectedCode.toLowerCase())).toBe(true);

    expect(await started).toBe(true);
    await ready;
    expect(await powered).toBe(true);
    pairedCert = remote.getCertificate();

    remote.sendKey(RemoteKeyCode.KEYCODE_DPAD_UP, RemoteDirection.SHORT);
    remote.sendKey(RemoteKeyCode.KEYCODE_MEDIA_FAST_FORWARD, RemoteDirection.START_LONG);
    remote.sendKey(RemoteKeyCode.KEYCODE_MEDIA_FAST_FORWARD, RemoteDirection.END_LONG);
    await wait(300);
    expect(received).toEqual([
      [RemoteKeyCode.KEYCODE_DPAD_UP, RemoteDirection.SHORT],
      [RemoteKeyCode.KEYCODE_MEDIA_FAST_FORWARD, RemoteDirection.START_LONG],
      [RemoteKeyCode.KEYCODE_MEDIA_FAST_FORWARD, RemoteDirection.END_LONG],
    ]);
    remote.stop();
  });

  test('une coupure après connexion déclenche une reconnexion automatique', async () => {
    const remote = new AndroidRemote('127.0.0.1', { ...options, cert: pairedCert });
    const secret = jest.fn();
    remote.on('secret', secret);
    const ready = once(remote, 'ready');
    await remote.start();
    await ready;
    expect(secret).not.toHaveBeenCalled();

    const reconnecting = once(remote, 'reconnecting');
    const readyAgain = once(remote, 'ready');
    remoteSockets.forEach(socket => socket.resetAndDestroy());
    await reconnecting;
    await readyAgain;
    remote.stop();
  });

  test('stop() pendant le délai de reconnexion ne relance aucune connexion', async () => {
    const remote = new AndroidRemote('127.0.0.1', { ...options, cert: pairedCert });
    const ready = once(remote, 'ready');
    await remote.start();
    await ready;

    const reconnecting = once(remote, 'reconnecting');
    remoteSockets.forEach(socket => socket.resetAndDestroy());
    await reconnecting;
    remote.stop();
    const before = remoteConnections;
    await wait(2500);
    expect(remoteConnections).toBe(before);
  });

  test('un refus avant connexion est signalé comme appairage révoqué', async () => {
    rejectRemote = true;
    try {
      const remote = new AndroidRemote('127.0.0.1', { ...options, cert: pairedCert });
      const unpaired = once(remote, 'unpaired');
      remote.start();
      await unpaired;
      remote.stop();
    } finally {
      rejectRemote = false;
    }
  });

  test('envoyer une commande sans connexion lève une erreur (au lieu de l’ignorer)', () => {
    const remote = new AndroidRemote('127.0.0.1', options);
    expect(() => remote.sendKey(RemoteKeyCode.KEYCODE_HOME, RemoteDirection.SHORT)).toThrow('Socket is closed');
  });
});
