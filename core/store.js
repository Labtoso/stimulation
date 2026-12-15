import { bus } from './bus.js';

const KEY = 'stimos.v1';

const defaults = () => ({
  settings: {
    volume: 0.5,
    muted: false,
    juice: 7,
    lang: navigator.language?.startsWith('de') ? 'de' : 'en',
    theme: 'default',
    cursor: 'default',
    haptics: true,
    strobeFree: true,
    crt: false,
    gyro: false,
    mascot: true,
  },
  game: {
    xp: 0,
    level: 1,
    kicks: 50,
    streakDays: 0,
    lastVisit: null,
    owned: ['theme:default', 'cursor:default'],
    achievements: {},
    stats: {},
    quests: { day: null, list: [] },
    weekly: { week: null, list: [] },
    scores: {},
  },
  overload: { consent: false, unlocked: false, meltdowns: 0 },
  video: { consent: null, bad: [], sound: false },
  v3: { fabrik: null, wheelDay: null, chests: 0 },
  secrets: { found: [] },
  firstRun: true,
});

function merge(base, saved) {
  if (!saved || typeof saved !== 'object') return base;
  for (const k of Object.keys(saved)) {
    if (base[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) {
      base[k] = merge(base[k], saved[k]);
    } else {
      base[k] = saved[k];
    }
  }
  return base;
}

function load() {
  try {
    return merge(defaults(), JSON.parse(localStorage.getItem(KEY)));
  } catch {
    return defaults();
  }
}

export const state = load();
state.video ||= { consent: null, bad: [], sound: false };
state.v3 ||= { fabrik: null, wheelDay: null, chests: 0 };

let saveTimer = 0;
export function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* quota or private mode */ }
  }, 150);
}

export function setSetting(key, value) {
  state.settings[key] = value;
  save();
  bus.emit('settings', { key, value });
}

export function resetAll() {
  localStorage.removeItem(KEY);
  location.reload();
}

window.addEventListener('pagehide', () => {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ignore */ }
});
