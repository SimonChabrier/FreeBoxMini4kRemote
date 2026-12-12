import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import type { Command } from '../../../shared/types';
import { actions, onFlash } from '../store';
import { Icon, type IconName } from './Icon';

type Props = {
  label?: string;
  icon?: IconName;
  iconSize?: number;
  iconColor?: string;
  // Commande envoyée au clic. Avec `holdable`, l'appui est maintenu (début et
  // fin d'appui long envoyés séparément) : c'est le Player qui gère la
  // répétition/accélération tant que le bouton reste enfoncé.
  command?: Command;
  holdable?: boolean;
  onPress?: () => void;
  disabled?: boolean;
  variant?: 'default' | 'accent' | 'alt' | 'ghost';
  className?: string;
  style?: CSSProperties;
  title?: string;
};

const FLASH_MS = 160;

export function RemoteButton({
  label,
  icon,
  iconSize = 26,
  iconColor,
  command,
  holdable,
  onPress,
  disabled,
  variant = 'default',
  className,
  style,
  title,
}: Props) {
  const [flashing, setFlashing] = useState(false);
  const holding = useRef(false);

  // S'allume quand la même commande est déclenchée au clavier.
  useEffect(() => {
    if (!command) return undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = onFlash(flashed => {
      if (flashed !== command) return;
      setFlashing(true);
      clearTimeout(timer);
      timer = setTimeout(() => setFlashing(false), FLASH_MS);
    });
    return () => {
      unsubscribe();
      clearTimeout(timer);
    };
  }, [command]);

  const press = () => {
    if (onPress) onPress();
    else if (command) actions.press(command);
  };

  const holdStart = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0 || !command) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    holding.current = true;
    actions.hold(command, true);
  };

  const holdEnd = () => {
    if (!holding.current || !command) return;
    holding.current = false;
    actions.hold(command, false);
  };

  const handlers = holdable
    ? { onPointerDown: holdStart, onPointerUp: holdEnd, onPointerCancel: holdEnd, onLostPointerCapture: holdEnd }
    : { onClick: press };

  return (
    <button
      type="button"
      // Les boutons ne prennent pas le focus : sinon Entrée/Espace
      // réactiveraient le dernier bouton cliqué au lieu des raccourcis.
      tabIndex={-1}
      onMouseDown={event => event.preventDefault()}
      disabled={disabled}
      title={title ?? label}
      aria-label={title ?? label}
      className={['remote-button', `remote-button--${variant}`, flashing && 'is-flashing', className]
        .filter(Boolean)
        .join(' ')}
      style={style}
      {...handlers}
    >
      {icon ? <Icon name={icon} size={iconSize} color={iconColor} /> : <span className="remote-button__label">{label}</span>}
    </button>
  );
}
