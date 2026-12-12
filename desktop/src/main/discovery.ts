import { Bonjour, type Service } from 'bonjour-service';
import type { DiscoveredPlayer } from '../shared/types';

// Les Android TV (dont le Player Mini 4K) annoncent le service de
// télécommande en mDNS / DNS-SD (_androidtvremote2._tcp) : on les trouve sans
// demander d'adresse IP.
const SERVICE_TYPE = 'androidtvremote2';
const IPV4 = /^\d+\.\d+\.\d+\.\d+$/;

export function playerHost(service: Pick<Service, 'addresses' | 'referer'>): string | undefined {
  const ipv4 = (service.addresses ?? []).filter(address => IPV4.test(address));
  if (service.referer?.address && IPV4.test(service.referer.address)) ipv4.push(service.referer.address);
  return ipv4.find(address => !address.startsWith('169.254.')) ?? ipv4[0];
}

// Écoute les annonces pendant `durationMs` puis renvoie les Players trouvés.
export function discoverPlayers(durationMs = 3000): Promise<DiscoveredPlayer[]> {
  return new Promise(resolve => {
    const found = new Map<string, DiscoveredPlayer>();
    let bonjour: Bonjour;
    try {
      bonjour = new Bonjour();
    } catch {
      resolve([]);
      return;
    }
    const browser = bonjour.find({ type: SERVICE_TYPE, protocol: 'tcp' }, service => {
      const host = playerHost(service);
      if (host) found.set(host, { name: service.name || host, host });
    });
    setTimeout(() => {
      browser.stop();
      bonjour.destroy();
      resolve([...found.values()].sort((a, b) => a.name.localeCompare(b.name)));
    }, durationMs);
  });
}
