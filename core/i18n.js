import { state } from './store.js';

// Texts live next to the code that uses them: tr('Deutsch', 'English').
export const tr = (de, en) => (state.settings.lang === 'en' ? (en ?? de) : de);
export const pick = (obj) => (obj && typeof obj === 'object' ? obj[state.settings.lang] ?? obj.de : obj);
export const rand = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const lines = (de, en) => (state.settings.lang === 'en' ? en : de);
