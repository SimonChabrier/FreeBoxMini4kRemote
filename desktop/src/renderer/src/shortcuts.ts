// Raccourcis clavier : la fenêtre se pilote entièrement au clavier.
import type { Command } from '../../shared/types';
import { actions, flash } from './store';

type Binding = { command: Command; holdable?: boolean };

// `key` (dépend de la disposition, ex: "m" en AZERTY comme en QWERTY) puis
// `code` (touche physique) pour les touches sans caractère.
const KEY_BINDINGS: Record<string, Binding> = {
  ArrowUp: { command: 'dpadUp' },
  ArrowDown: { command: 'dpadDown' },
  ArrowLeft: { command: 'dpadLeft', holdable: true },
  ArrowRight: { command: 'dpadRight', holdable: true },
  Enter: { command: 'ok' },
  Backspace: { command: 'back' },
  Home: { command: 'home' },
  h: { command: 'home' },
  m: { command: 'mute' },
  '+': { command: 'volumeUp' },
  '=': { command: 'volumeUp' },
  '-': { command: 'volumeDown' },
  ' ': { command: 'playPause' },
  MediaPlayPause: { command: 'playPause' },
  r: { command: 'rewind', holdable: true },
  f: { command: 'fastForward', holdable: true },
  PageUp: { command: 'channelUp' },
  PageDown: { command: 'channelDown' },
  p: { command: 'power' },
};

const CODE_BINDINGS: Record<string, Binding> = {
  NumpadAdd: { command: 'volumeUp' },
  NumpadSubtract: { command: 'volumeDown' },
  NumpadEnter: { command: 'ok' },
};

export const SHORTCUT_HELP: [string, string][] = [
  ['↑ ↓ ← →', 'Navigation (← → maintenables)'],
  ['Entrée', 'OK'],
  ['Retour arrière', 'Retour'],
  ['H / Origine', 'Accueil'],
  ['0 – 9', 'Chiffres (chaîne)'],
  ['Page ↑ / Page ↓', 'Chaîne suivante / précédente'],
  ['+ / −', 'Volume'],
  ['M', 'Muet'],
  ['Espace', 'Lecture / Pause'],
  ['R / F', 'Retour / avance rapide (maintenir)'],
  ['P', 'Power'],
];

// Les chiffres passent par la touche physique : en AZERTY la rangée du haut
// donne "&é"(…" sans Maj, mais on veut toujours le chiffre.
function digitFromCode(code: string): number | null {
  const match = /^(?:Digit|Numpad)(\d)$/.exec(code);
  return match ? Number(match[1]) : null;
}

function bindingFor(event: KeyboardEvent): Binding | undefined {
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  return CODE_BINDINGS[event.code] ?? KEY_BINDINGS[key];
}

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
}

export function installShortcuts(isEnabled: () => boolean): () => void {
  const held = new Set<Command>();

  const onKeyDown = (event: KeyboardEvent) => {
    if (!isEnabled() || isTyping(event.target) || event.ctrlKey || event.altKey || event.metaKey) return;

    const digit = digitFromCode(event.code);
    if (digit !== null) {
      event.preventDefault();
      if (!event.repeat) actions.number(digit);
      return;
    }

    const binding = bindingFor(event);
    if (!binding) return;
    event.preventDefault();
    const { command, holdable } = binding;

    if (holdable) {
      // La répétition automatique du clavier est ignorée : c'est le Player
      // qui répète tant qu'il n'a pas reçu la fin de l'appui long.
      if (held.has(command)) return;
      held.add(command);
      actions.hold(command, true);
    } else {
      // Les autres touches (↑ ↓, volume…) se répètent quand on les maintient.
      if (event.repeat && (command === 'power' || command === 'ok' || command === 'playPause' || command === 'mute')) return;
      actions.press(command);
    }
    flash(command);
  };

  const release = (command: Command) => {
    if (!held.delete(command)) return;
    actions.hold(command, false);
  };

  const onKeyUp = (event: KeyboardEvent) => {
    const binding = bindingFor(event);
    if (binding?.holdable) release(binding.command);
  };

  // Fenêtre qui perd le focus pendant un appui long : on termine l'appui
  // pour ne pas laisser le Player en avance rapide indéfiniment.
  const onBlur = () => [...held].forEach(release);

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  return () => {
    onBlur();
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
  };
}
