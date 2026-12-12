import { generateKeyPairSync } from 'node:crypto';
import forge from 'node-forge';

export type Certificate = { key: string; cert: string };

// Certificat client auto-signé présenté au Player pendant l'appairage puis à
// chaque connexion. Sur mobile la génération RSA passait par un modPow natif ;
// ici on utilise directement la crypto de Node (bien plus rapide que forge en
// pur JS), forge ne sert qu'à construire et signer le X.509.
export function generateCertificate(name: string): Certificate {
  const { privateKey: privatePem } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
  });
  const privateKey = forge.pki.privateKeyFromPem(privatePem);
  const publicKey = forge.pki.setRsaPublicKey(privateKey.n, privateKey.e);

  const notBefore = new Date();
  notBefore.setUTCFullYear(2021);
  const notAfter = new Date();
  notAfter.setUTCFullYear(2099);

  const cert = forge.pki.createCertificate();
  cert.publicKey = publicKey;
  cert.serialNumber = '01' + forge.util.bytesToHex(forge.random.getBytesSync(19));
  cert.validity.notBefore = notBefore;
  cert.validity.notAfter = notAfter;
  const attributes = [
    { name: 'commonName', value: name },
    { name: 'countryName', value: 'FR' },
    { shortName: 'ST', value: 'ST' },
    { name: 'localityName', value: 'LOC' },
    { name: 'organizationName', value: 'O' },
    { shortName: 'OU', value: 'OU' },
  ];
  cert.setSubject(attributes);
  cert.setIssuer(attributes);
  cert.sign(privateKey, forge.md.sha256.create());

  return { cert: forge.pki.certificateToPem(cert), key: privatePem };
}
