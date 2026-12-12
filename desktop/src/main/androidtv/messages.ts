import protobufjs from 'protobufjs';
import remoteMessageProto from './remotemessage.proto';
import pairingMessageProto from './pairingmessage.proto';

export type SystemInfo = { manufacturer: string; model: string };

/* eslint-disable @typescript-eslint/no-explicit-any */
type Message = any;

export class RemoteMessages {
  private readonly RemoteMessage: protobufjs.Type;
  readonly RemoteKeyCode: Record<string, number>;
  readonly RemoteDirection: Record<string, number>;

  constructor(private readonly systeminfo: SystemInfo) {
    const root = protobufjs.parse(remoteMessageProto).root;
    this.RemoteMessage = root.lookupType('remote.RemoteMessage');
    this.RemoteKeyCode = root.lookupEnum('remote.RemoteKeyCode').values;
    this.RemoteDirection = root.lookupEnum('remote.RemoteDirection').values;
  }

  private create(payload: Record<string, unknown>): Uint8Array {
    const error = this.RemoteMessage.verify(payload);
    if (error) throw new Error(error);
    return this.RemoteMessage.encodeDelimited(this.RemoteMessage.create(payload)).finish();
  }

  createRemoteConfigure(): Uint8Array {
    return this.create({
      remoteConfigure: {
        code1: 622,
        deviceInfo: {
          model: this.systeminfo.model,
          vendor: this.systeminfo.manufacturer,
          unknown1: 1,
          unknown2: '1',
          packageName: 'androidtv-remote',
          appVersion: '1.0.0',
        },
      },
    });
  }

  createRemoteSetActive(active: number): Uint8Array {
    return this.create({ remoteSetActive: { active } });
  }

  createRemotePingResponse(val1: number): Uint8Array {
    return this.create({ remotePingResponse: { val1 } });
  }

  createRemoteKeyInject(direction: number, keyCode: number): Uint8Array {
    return this.create({ remoteKeyInject: { keyCode, direction } });
  }

  createRemoteAppLinkLaunchRequest(appLink: string): Uint8Array {
    return this.create({ remoteAppLinkLaunchRequest: { appLink } });
  }

  parse(buffer: Buffer): Message {
    return this.RemoteMessage.decodeDelimited(buffer);
  }
}

export class PairingMessages {
  private readonly PairingMessage: protobufjs.Type;
  readonly Status: Record<string, number>;
  private readonly RoleType: Record<string, number>;
  private readonly EncodingType: Record<string, number>;

  constructor(private readonly systeminfo: SystemInfo) {
    const root = protobufjs.parse(pairingMessageProto).root;
    this.PairingMessage = root.lookupType('pairing.PairingMessage');
    this.Status = root.lookupEnum('pairing.PairingMessage.Status').values;
    this.RoleType = root.lookupEnum('RoleType').values;
    this.EncodingType = root.lookupEnum('pairing.PairingEncoding.EncodingType').values;
  }

  private create(payload: Record<string, unknown>): Uint8Array {
    const full = { ...payload, status: this.Status.STATUS_OK, protocolVersion: 2 };
    const error = this.PairingMessage.verify(full);
    if (error) throw new Error(error);
    return this.PairingMessage.encodeDelimited(this.PairingMessage.create(full)).finish();
  }

  private encoding() {
    return { type: this.EncodingType.ENCODING_TYPE_HEXADECIMAL, symbolLength: 6 };
  }

  createPairingRequest(serviceName: string): Uint8Array {
    return this.create({ pairingRequest: { serviceName, clientName: this.systeminfo.model } });
  }

  createPairingOption(): Uint8Array {
    return this.create({
      pairingOption: { preferredRole: this.RoleType.ROLE_TYPE_INPUT, inputEncodings: [this.encoding()] },
    });
  }

  createPairingConfiguration(): Uint8Array {
    return this.create({
      pairingConfiguration: { clientRole: this.RoleType.ROLE_TYPE_INPUT, encoding: this.encoding() },
    });
  }

  createPairingSecret(secret: number[]): Uint8Array {
    return this.create({ pairingSecret: { secret: Uint8Array.from(secret) } });
  }

  parse(buffer: Buffer): Message {
    return this.PairingMessage.decodeDelimited(buffer);
  }
}
