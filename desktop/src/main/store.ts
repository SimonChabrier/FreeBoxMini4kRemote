import { app, safeStorage } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type { SavedPlayer } from '../shared/types';
import type { Certificate } from './androidtv';

export const DEFAULT_HOST = '192.168.0.50';

type Settings = {
  host: string;
  players: SavedPlayer[];
  favorites: number[];
  alwaysOnTop: boolean;
  bounds?: { x: number; y: number };
};

const DEFAULTS: Settings = { host: DEFAULT_HOST, players: [], favorites: [], alwaysOnTop: false };

function file(name: string): string {
  return path.join(app.getPath('userData'), name);
}

function readJson<T>(name: string, fallback: T): T {
  try {
    return JSON.parse(fs.readFileSync(file(name), 'utf8')) as T;
  } catch {
    return fallback;
  }
}

function writeJson(name: string, value: unknown) {
  fs.mkdirSync(app.getPath('userData'), { recursive: true });
  const target = file(name);
  const tmp = `${target}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2), 'utf8');
  fs.renameSync(tmp, target);
}

let settings: Settings | null = null;

export function getSettings(): Settings {
  settings ??= { ...DEFAULTS, ...readJson<Partial<Settings>>('settings.json', {}) };
  return settings;
}

export function updateSettings(patch: Partial<Settings>): Settings {
  settings = { ...getSettings(), ...patch };
  writeJson('settings.json', settings);
  return settings;
}

// Certificats d'appairage, un par Player (clé = IP), chiffrés avec le
// coffre-fort de l'OS (DPAPI sous Windows) quand il est disponible — c'est
// l'équivalent du Keychain utilisé sur mobile.
type StoredCerts = Record<string, { encrypted: boolean; data: string }>;

export function loadCertificate(host: string): Certificate | undefined {
  const entry = readJson<StoredCerts>('certificates.json', {})[host];
  if (!entry) return undefined;
  try {
    const json = entry.encrypted
      ? safeStorage.decryptString(Buffer.from(entry.data, 'base64'))
      : Buffer.from(entry.data, 'base64').toString('utf8');
    return JSON.parse(json) as Certificate;
  } catch (error) {
    console.warn('Certificat illisible, un nouvel appairage sera nécessaire', error);
    return undefined;
  }
}

export function saveCertificate(host: string, cert: Certificate) {
  const certs = readJson<StoredCerts>('certificates.json', {});
  const json = JSON.stringify(cert);
  const encrypted = safeStorage.isEncryptionAvailable();
  certs[host] = {
    encrypted,
    data: encrypted ? safeStorage.encryptString(json).toString('base64') : Buffer.from(json).toString('base64'),
  };
  writeJson('certificates.json', certs);
}

export function deleteCertificate(host: string) {
  const certs = readJson<StoredCerts>('certificates.json', {});
  if (host in certs) {
    delete certs[host];
    writeJson('certificates.json', certs);
  }
}
