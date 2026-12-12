import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { ConnectionState, SavedPlayer } from '../../../shared/types';
import { actions, useSnapshot } from '../store';
import { SHORTCUT_HELP } from '../shortcuts';
import { CHANNEL_ROWS } from './RemoteSections';
import { Icon } from './Icon';
import { DiscoveredPlayers } from './DiscoveredPlayers';

type Props = { onClose: () => void };

function statusLabel(state: ConnectionState, playerName?: string): string {
  switch (state) {
    case 'connected':
      return playerName ? `Connecté — ${playerName}` : 'Connecté';
    case 'connecting':
      return 'Connexion en cours…';
    case 'reconnecting':
      return 'Reconnexion en cours…';
    case 'pairing_required':
      return 'Entrez le code affiché sur la TV';
    case 'error':
      return 'Erreur de connexion, réessayez';
    default:
      return 'Déconnecté';
  }
}

function statusTone(state: ConnectionState): 'online' | 'reconnecting' | 'offline' {
  if (state === 'connected') return 'online';
  if (state === 'connecting' || state === 'reconnecting' || state === 'pairing_required') return 'reconnecting';
  return 'offline';
}

function Hint({ children }: { children: ReactNode }) {
  return (
    <p className="hint">
      <Icon name="information-outline" size={14} color="var(--text-muted)" />
      <span>{children}</span>
    </p>
  );
}

function Collapsible({ title, open, onToggle, children }: { title: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <section className="collapsible">
      <button type="button" className="collapsible__header" onClick={onToggle} aria-expanded={open}>
        <span>{title}</span>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={22} color="var(--text-muted)" />
      </button>
      {open && <div className="collapsible__content">{children}</div>}
    </section>
  );
}

function FavoriteChannelsList() {
  const { favorites } = useSnapshot();
  const hasFavorites = favorites.length > 0;
  return (
    <div className="favorites">
      {CHANNEL_ROWS.map(row => (
        <div key={row.join('-')} className="row">
          {row.map(value => {
            const isFavorite = favorites.includes(value);
            return (
              <button
                key={value}
                type="button"
                className="favorite-chip"
                style={{ opacity: !hasFavorites || isFavorite ? 1 : 0.3 }}
                onClick={() => actions.toggleFavorite(value)}
                aria-pressed={isFavorite}
                title={`Chaîne ${value}${isFavorite ? ' (favorite)' : ''}`}
              >
                {value}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

export function SettingsModal({ onClose }: Props) {
  const { state, host, players } = useSnapshot();
  const [ipInput, setIpInput] = useState(host);
  const [nameInput, setNameInput] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState(false);
  const [addPlayerOpen, setAddPlayerOpen] = useState(players.length === 0);
  const [favoritesOpen, setFavoritesOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const connected = state === 'connected';
  const pairing = state === 'pairing_required';
  const currentPlayer = players.find(p => p.host === host);

  // Un appairage vient de démarrer : le formulaire (et donc le champ code)
  // doit être visible.
  useEffect(() => {
    if (pairing) setAddPlayerOpen(true);
  }, [pairing]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const connectToHost = (targetHost: string) => {
    setIpInput(targetHost);
    setPinInput('');
    setPinError(false);
    actions.connect(targetHost);
  };

  const addAndConnect = async (name: string, targetHost: string) => {
    await actions.savePlayer(name, targetHost);
    setNameInput('');
    connectToHost(targetHost);
  };

  const handleSaveAndConnect = (event: FormEvent) => {
    event.preventDefault();
    const trimmedHost = ipInput.trim();
    if (!trimmedHost) return;
    addAndConnect(nameInput.trim() || trimmedHost, trimmedHost);
  };

  const handleSelectPlayer = (player: SavedPlayer) => {
    setAddPlayerOpen(false);
    connectToHost(player.host);
  };

  const handleSubmitPin = async (event: FormEvent) => {
    event.preventDefault();
    const accepted = await actions.submitPairingCode(pinInput.trim());
    setPinError(!accepted);
    if (accepted) setPinInput('');
  };

  return (
    <div className="backdrop" onMouseDown={event => event.target === event.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <div className="sheet__title-row">
          <h1 id="settings-title">Réglages</h1>
          <button type="button" className="icon-button" onClick={onClose} title="Fermer (Échap)">
            <Icon name="close" size={24} color="var(--text-muted)" />
          </button>
        </div>

        <div className={`status status--${statusTone(state)}`}>{statusLabel(state, currentPlayer?.name)}</div>

        <div className="sheet__body">
          {players.length > 0 && (
            <>
              <Hint>Players enregistrés — cliquez pour vous y connecter</Hint>
              {players.map(player => {
                const active = player.host === host && connected;
                return (
                  <div key={player.host} className="player-row">
                    <button type="button" className="player-row__info" onClick={() => handleSelectPlayer(player)}>
                      <Icon name={active ? 'remote-tv' : 'remote-tv-off'} size={18} color={active ? 'var(--online)' : 'var(--text-muted)'} />
                      <span>
                        <span className="player-row__name">{player.name}</span>
                        <span className="player-row__host">{player.host}</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      onClick={() => actions.removePlayer(player.host)}
                      title={`Supprimer ${player.name} (et son appairage)`}
                    >
                      <Icon name="trash-can-outline" size={20} color="var(--text-muted)" />
                    </button>
                  </div>
                );
              })}
              {(state === 'error' || state === 'disconnected') && currentPlayer && (
                <div className="button-row">
                  <button type="button" className="secondary-button" onClick={() => actions.reconnect()}>
                    Réessayer
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => actions.repair()}
                    title="Oublie le certificat et affiche un nouveau code sur la TV"
                  >
                    Réappairer
                  </button>
                </div>
              )}
            </>
          )}

          <Collapsible title="Ajouter un Player" open={addPlayerOpen} onToggle={() => setAddPlayerOpen(open => !open)}>
            {!pairing && (
              <DiscoveredPlayers
                savedHosts={players.map(p => p.host)}
                onSelect={player => addAndConnect(player.name, player.host)}
              />
            )}

            <form onSubmit={handleSaveAndConnect}>
              {!pairing && <p className="manual-title">Ou saisissez son adresse IP</p>}
              <label className="field">
                <span>Nom (optionnel)</span>
                <input value={nameInput} onChange={e => setNameInput(e.target.value)} placeholder="Salon" />
              </label>
              <label className="field">
                <span>Adresse IP du Player 4K</span>
                <input
                  value={ipInput}
                  onChange={e => setIpInput(e.target.value)}
                  placeholder="192.168.0.50"
                  spellCheck={false}
                />
              </label>
              <button type="submit" className="primary-button">
                Enregistrer et se connecter
              </button>
            </form>

            {pairing && (
              <form onSubmit={handleSubmitPin}>
                <label className="field">
                  <span>Code affiché sur la TV</span>
                  <input
                    value={pinInput}
                    onChange={e => {
                      setPinInput(e.target.value.toUpperCase());
                      setPinError(false);
                    }}
                    placeholder="A1B2C3"
                    maxLength={6}
                    spellCheck={false}
                    autoFocus
                    className={pinError ? 'has-error' : undefined}
                  />
                </label>
                {pinError && <p className="field-error">Code incorrect, vérifiez les 6 caractères affichés.</p>}
                <button type="submit" className="primary-button">
                  Valider le code
                </button>
              </form>
            )}
          </Collapsible>

          <Collapsible title="Chaînes favorites" open={favoritesOpen} onToggle={() => setFavoritesOpen(open => !open)}>
            <Hint>Cliquez une chaîne pour l'ajouter ou la retirer des favoris</Hint>
            <FavoriteChannelsList />
          </Collapsible>

          <Collapsible title="Raccourcis clavier" open={shortcutsOpen} onToggle={() => setShortcutsOpen(open => !open)}>
            <dl className="shortcuts">
              {SHORTCUT_HELP.map(([keys, description]) => (
                <div key={keys}>
                  <dt>{keys}</dt>
                  <dd>{description}</dd>
                </div>
              ))}
            </dl>
          </Collapsible>
        </div>
      </div>
    </div>
  );
}
