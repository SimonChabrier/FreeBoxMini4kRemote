import { useCallback, useEffect, useRef, useState } from 'react';
import { Header } from './components/Header';
import { AppShortcuts, ControlRow, DPad, MediaControls, NumericPad } from './components/RemoteSections';
import { SettingsModal } from './components/SettingsModal';
import { installShortcuts } from './shortcuts';
import { useSnapshot } from './store';

export function App() {
  const { state, players } = useSnapshot();
  const connected = state === 'connected';
  // Aucun Player enregistré au premier lancement : réglages ouverts d'office.
  const [settingsVisible, setSettingsVisible] = useState(players.length === 0);
  const settingsRef = useRef(settingsVisible);
  settingsRef.current = settingsVisible;

  // Premier appairage (la TV affiche un code à saisir) ou échec de connexion
  // (boutons Réessayer / Réappairer) : on ouvre directement les réglages.
  useEffect(() => {
    if (state === 'pairing_required' || state === 'error') setSettingsVisible(true);
  }, [state]);

  // Raccourcis actifs seulement hors réglages (on y tape une IP, un code…).
  useEffect(() => installShortcuts(() => !settingsRef.current), []);

  const closeSettings = useCallback(() => setSettingsVisible(false), []);

  return (
    <main className="app">
      <Header state={state} disabled={!connected} onPressSettings={() => setSettingsVisible(true)} />
      <NumericPad disabled={!connected} />
      <ControlRow disabled={!connected} />
      <DPad disabled={!connected} />
      <div className="media-and-apps">
        <MediaControls disabled={!connected} />
        <AppShortcuts disabled={!connected} />
      </div>
      {settingsVisible && <SettingsModal onClose={closeSettings} />}
    </main>
  );
}
