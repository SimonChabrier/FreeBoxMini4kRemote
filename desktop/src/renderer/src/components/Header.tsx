import type { ConnectionState } from '../../../shared/types';
import { actions, useSnapshot } from '../store';
import { Icon } from './Icon';
import { RemoteButton } from './RemoteButton';

type Props = {
  state: ConnectionState;
  disabled: boolean;
  onPressSettings: () => void;
};

const BLINKING_STATES: ConnectionState[] = ['connecting', 'reconnecting'];

export function connectionIcon(state: ConnectionState) {
  if (state === 'connected') return { name: 'remote-tv', color: 'var(--online)' } as const;
  if (BLINKING_STATES.includes(state)) return { name: 'remote-tv', color: 'var(--reconnecting)' } as const;
  return { name: 'remote-tv-off', color: 'var(--offline)' } as const;
}

export function Header({ state, disabled, onPressSettings }: Props) {
  const { poweredOn, alwaysOnTop } = useSnapshot();
  const { name, color } = connectionIcon(state);

  return (
    <header className="header">
      <RemoteButton
        icon="power"
        iconSize={24}
        iconColor={poweredOn ? 'var(--online)' : 'var(--offline)'}
        command="power"
        variant="ghost"
        disabled={disabled}
        title={poweredOn ? 'Power — allumé (P)' : 'Power — éteint (P)'}
      />
      <div className="header__right">
        <span
          className={BLINKING_STATES.includes(state) ? 'blink' : undefined}
          title={state === 'connected' ? 'Connecté' : 'Non connecté'}
        >
          <Icon name={name} size={22} color={color} />
        </span>
        <button
          type="button"
          className="icon-button"
          onClick={() => actions.setAlwaysOnTop(!alwaysOnTop)}
          title={alwaysOnTop ? 'Ne plus garder au premier plan' : 'Garder au premier plan'}
          aria-pressed={alwaysOnTop}
        >
          <Icon name={alwaysOnTop ? 'pin' : 'pin-off'} size={20} color={alwaysOnTop ? 'var(--accent)' : 'var(--text-muted)'} />
        </button>
        <button type="button" className="icon-button" onClick={onPressSettings} title="Réglages">
          <Icon name="cog" size={24} color="var(--text-muted)" />
        </button>
      </div>
    </header>
  );
}
