import { bus } from './bus.js';

// Theme colours read once per theme change instead of getComputedStyle every frame.
export const colors = {};
const KEYS = ['bg', 'bg-2', 'surface', 'surface-2', 'line', 'line-2', 'text', 'muted', 'dim', 'accent', 'accent-2'];

export function readColors() {
  const cs = getComputedStyle(document.body);
  for (const k of KEYS) colors[k] = cs.getPropertyValue('--' + k).trim();
}
readColors();
bus.on('theme', () => requestAnimationFrame(readColors));
