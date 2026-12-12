// Équivalents des composants mobiles NumericPad, ControlRow, DPad,
// MediaControls et AppShortcuts.
import { APP_LINKS } from '../../../shared/types';
import { actions, useSnapshot } from '../store';
import { RemoteButton } from './RemoteButton';

type Props = { disabled: boolean };

export const CHANNEL_ROWS = [
  [1, 2, 3, 4, 5],
  [6, 7, 8, 9, 10],
  [11, 12, 13, 14, 15],
  [16, 17, 18, 19, 20],
  [21, 22, 23, 24, 25],
];

export function NumericPad({ disabled }: Props) {
  const { favorites } = useSnapshot();
  const hasFavorites = favorites.length > 0;

  return (
    <div className="section numeric-pad">
      {CHANNEL_ROWS.map(row => (
        <div key={row.join('-')} className="row">
          {row.map(value => (
            <RemoteButton
              key={value}
              label={String(value)}
              title={`Chaîne ${value}`}
              onPress={() => actions.number(value)}
              disabled={disabled}
              className="remote-button--channel"
              style={{ opacity: disabled ? undefined : !hasFavorites || favorites.includes(value) ? 1 : 0.3 }}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

export function ControlRow({ disabled }: Props) {
  return (
    <div className="row control-row">
      <RemoteButton icon="home" command="home" disabled={disabled} title="Accueil (H)" />
      <RemoteButton icon="arrow-u-left-top" command="back" disabled={disabled} title="Retour (Retour arrière)" />
      <RemoteButton icon="volume-mute" command="mute" disabled={disabled} title="Muet (M)" />
      <RemoteButton icon="volume-minus" command="volumeDown" disabled={disabled} title="Volume − (−)" />
      <RemoteButton icon="volume-plus" command="volumeUp" disabled={disabled} title="Volume + (+)" />
    </div>
  );
}

export function DPad({ disabled }: Props) {
  return (
    <div className="section dpad">
      <RemoteButton icon="arrow-up-bold" command="dpadUp" disabled={disabled} title="Haut (↑)" />
      <div className="row">
        <RemoteButton icon="arrow-left-bold" command="dpadLeft" holdable disabled={disabled} title="Gauche (←)" />
        <RemoteButton label="OK" command="ok" variant="accent" disabled={disabled} title="OK (Entrée)" />
        <RemoteButton icon="arrow-right-bold" command="dpadRight" holdable disabled={disabled} title="Droite (→)" />
      </div>
      <RemoteButton icon="arrow-down-bold" command="dpadDown" disabled={disabled} title="Bas (↓)" />
    </div>
  );
}

export function MediaControls({ disabled }: Props) {
  return (
    <div className="row">
      <RemoteButton icon="rewind" command="rewind" holdable disabled={disabled} title="Retour rapide (R)" />
      <RemoteButton icon="play-pause" command="playPause" disabled={disabled} title="Lecture / Pause (Espace)" />
      <RemoteButton icon="fast-forward" command="fastForward" holdable disabled={disabled} title="Avance rapide (F)" />
    </div>
  );
}

export function AppShortcuts({ disabled }: Props) {
  return (
    <div className="row">
      <RemoteButton
        icon="youtube"
        iconColor="#FF0000"
        variant="alt"
        onPress={() => actions.appLink(APP_LINKS.youtube)}
        disabled={disabled}
        title="YouTube"
      />
      <RemoteButton
        icon="video-box"
        iconColor="#00A8E1"
        variant="alt"
        onPress={() => actions.appLink(APP_LINKS.primeVideo)}
        disabled={disabled}
        title="Prime Video"
      />
    </div>
  );
}
