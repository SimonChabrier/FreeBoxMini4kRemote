import { useCallback, useEffect, useRef, useState } from 'react';
import type { DiscoveredPlayer } from '../../../shared/types';
import { actions } from '../store';
import { Icon } from './Icon';

type Props = {
  // Hôtes déjà enregistrés : inutile de les reproposer.
  savedHosts: string[];
  onSelect: (player: DiscoveredPlayer) => void;
};

// Liste des Players annoncés sur le réseau local (mDNS), recherchés à
// l'ouverture puis à la demande.
export function DiscoveredPlayers({ savedHosts, onSelect }: Props) {
  const [players, setPlayers] = useState<DiscoveredPlayer[]>([]);
  const [scanning, setScanning] = useState(false);
  const scanId = useRef(0);

  const scan = useCallback(async () => {
    const id = ++scanId.current;
    setScanning(true);
    try {
      const found = await actions.discoverPlayers();
      if (scanId.current === id) setPlayers(found);
    } finally {
      if (scanId.current === id) setScanning(false);
    }
  }, []);

  useEffect(() => {
    scan();
    return () => {
      scanId.current++;
    };
  }, [scan]);

  const found = players.filter(player => !savedHosts.includes(player.host));

  return (
    <div className="discovered">
      <div className="discovered__header">
        <span>Players détectés sur le réseau</span>
        <button type="button" className="icon-button" onClick={scan} disabled={scanning} title="Relancer la recherche">
          <Icon name="refresh" size={18} color="var(--text-muted)" />
        </button>
      </div>

      {found.map(player => (
        <button key={player.host} type="button" className="discovered__player" onClick={() => onSelect(player)}>
          <Icon name="television" size={18} color="var(--accent)" />
          <span className="discovered__text">
            <span className="player-row__name">{player.name}</span>
            <span className="player-row__host">{player.host}</span>
          </span>
          <Icon name="plus" size={20} color="var(--text-muted)" />
        </button>
      ))}

      {found.length === 0 && (
        <p className="discovered__empty">
          {scanning
            ? 'Recherche en cours… (Player allumé et sur le même réseau)'
            : players.length > 0
              ? 'Les Players détectés sont déjà enregistrés.'
              : 'Aucun Player trouvé. Saisissez son adresse IP ci-dessous.'}
        </p>
      )}
    </div>
  );
}
