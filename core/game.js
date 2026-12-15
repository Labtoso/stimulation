import { state, save } from './store.js';
import { bus } from './bus.js';
import { tr, pick } from './i18n.js';
import { sfx } from '../audio/sfx.js';
import { confetti, floatText } from '../fx/particles.js';
import { haptic } from '../fx/juice.js';

export const xpForLevel = (lvl) => Math.round(80 * Math.pow(lvl, 1.55));

const ACH = {
  first_click: { de: 'Hallo Welt', en: 'Hello world', dd: 'Einmal geklickt. Stark.', ed: 'Clicked once. Impressive.', xp: 10 },
  boot_skip: { de: 'Ungeduldig', en: 'Impatient', dd: 'Boot übersprungen. Wir haben extra gelogen für dich.', ed: 'Skipped the boot. We lied for you and everything.', xp: 15 },
  pop_100: { de: 'Blasenschwäche', en: 'Weak bladder', dd: '100 Blasen geplatzt.', ed: 'Popped 100 bubbles.', xp: 40 },
  pop_combo_25: { de: 'Popcorn-Maschine', en: 'Popcorn machine', dd: '25er Combo in Pop Lab.', ed: '25 combo in Pop Lab.', xp: 60 },
  domino_100: { de: 'Kettenraucher', en: 'Chain reaction', dd: '100 Dominos in einer Kette.', ed: '100 dominoes in one chain.', xp: 60 },
  sand_10k: { de: 'Sandmann', en: 'Sandman', dd: '10.000 Körner verschüttet.', ed: 'Spilled 10,000 grains.', xp: 40 },
  draw_12: { de: 'Kaleido-Kopf', en: 'Kaleido brain', dd: 'Mit 12-facher Symmetrie gemalt.', ed: 'Painted with 12-way symmetry.', xp: 30 },
  rhythm_perfect_20: { de: 'Taktgefühl', en: 'Got rhythm', dd: '20 perfekte Treffer am Stück.', ed: '20 perfect hits in a row.', xp: 80 },
  slice_50: { de: 'Sushimeister', en: 'Sushi master', dd: '50 Dinge zerteilt.', ed: 'Sliced 50 things.', xp: 40 },
  fidget_500: { de: 'Zappelphilipp', en: 'Fidgeter', dd: '500 mal an der Fidget Box rumgespielt.', ed: 'Fiddled with the Fidget Box 500 times.', xp: 50 },
  synth_loop: { de: 'Produzent', en: 'Producer', dd: 'Einen Loop aufgenommen.', ed: 'Recorded a loop.', xp: 30 },
  zen_60: { de: 'Innerer Teich', en: 'Inner pond', dd: '60 Sekunden im Zen-Teich nichts kaputt gemacht.', ed: '60 seconds in the Zen Pond without breaking anything.', xp: 50 },
  overload_open: { de: 'Mutig oder dumm', en: 'Brave or dumb', dd: 'Den roten Knopf gedrückt.', ed: 'Pressed the red button.', xp: 50 },
  overload_10: { de: 'Auf Elf gedreht', en: 'Turned it to eleven', dd: 'Overload Stufe 10 erreicht.', ed: 'Reached Overload level 10.', xp: 80 },
  meltdown: { de: 'Gehirn gegrillt', en: 'Brain grilled', dd: 'Den Meltdown überlebt.', ed: 'Survived the meltdown.', xp: 200 },
  panic: { de: 'Notbremse', en: 'Emergency brake', dd: 'Panik-Knopf benutzt. Völlig okay.', ed: 'Used the panic button. Totally fine.', xp: 20 },
  clickall_200: { de: 'Klickwütig', en: 'Click frenzy', dd: '200 Ziele in Klick alles.', ed: '200 targets in Click Everything.', xp: 80 },
  spam_30: { de: 'Popup-Killer', en: 'Popup killer', dd: '30 Popups in Folge weggeklickt.', ed: 'Closed 30 popups in a row.', xp: 60 },
  idle: { de: 'Nichts tun', en: 'Doing nothing', dd: 'Drei Minuten gar nichts gemacht. Meisterhaft.', ed: 'Did absolutely nothing for three minutes. Masterful.', xp: 50 },
  konami: { de: 'Alte Schule', en: 'Old school', dd: 'Den Code kennst du also.', ed: 'So you know the code.', xp: 100 },
  calc: { de: 'Mathe ist relativ', en: 'Math is relative', dd: 'Vom Taschenrechner angelogen worden.', ed: 'Got lied to by the calculator.', xp: 20 },
  runaway: { de: 'Erwischt', en: 'Caught it', dd: 'Das flüchtige Fenster gefangen.', ed: 'Caught the runaway window.', xp: 120 },
  trash: { de: 'Müllflüsterer', en: 'Trash whisperer', dd: 'Den Papierkorb gefüttert.', ed: 'Fed the trash bin.', xp: 20 },
  shopper: { de: 'Konsument', en: 'Consumer', dd: 'Etwas im Shop gekauft.', ed: 'Bought something in the shop.', xp: 30 },
  level_5: { de: 'Stammgast', en: 'Regular', dd: 'Level 5 erreicht.', ed: 'Reached level 5.', xp: 0 },
  level_10: { de: 'Süchtig? Nein.', en: 'Addicted? No.', dd: 'Level 10 erreicht.', ed: 'Reached level 10.', xp: 0 },
  combo_50: { de: 'Finger aus Stahl', en: 'Steel fingers', dd: '50er Combo irgendwo im System.', ed: '50 combo anywhere in the system.', xp: 70 },
  streak_3: { de: 'Wiederholungstäter', en: 'Repeat offender', dd: 'Drei Tage hintereinander da.', ed: 'Three days in a row.', xp: 60 },
  quest_all: { de: 'Fleißbienchen', en: 'Busy bee', dd: 'Alle Tagesquests erledigt.', ed: 'All daily quests done.', xp: 60 },
  mascot_poke: { de: 'Lass ihn in Ruhe', en: 'Leave him alone', dd: 'Das Maskottchen 20 mal angestupst.', ed: 'Poked the mascot 20 times.', xp: 25 },
  night_owl: { de: 'Nachteule', en: 'Night owl', dd: 'Zwischen 2 und 5 Uhr hier gewesen.', ed: 'Visited between 2 and 5 am.', xp: 30 },
  fabrik_1m: { de: 'Großindustrie', en: 'Heavy industry', dd: 'Eine Million mg Dopamin produziert.', ed: 'Produced a million mg of dopamine.', xp: 100 },
  whack_150: { de: 'Blob-Vernichter', en: 'Blob crusher', dd: '150 Punkte in Hau drauf.', ed: '150 points in Squash It.', xp: 80 },
  chain_all: { de: 'Keiner entkommt', en: 'Nobody escapes', dd: 'In der Kettenreaktion alle Bälle erwischt.', ed: 'Caught every ball in Chain Reaction.', xp: 60 },
  chain_15: { de: 'Kettenhund', en: 'Chain master', dd: 'Level 15 der Kettenreaktion geschafft.', ed: 'Beat level 15 of Chain Reaction.', xp: 120 },
  soap_100: { de: 'Seifenoper', en: 'Soap opera', dd: '100 Scheiben Seife geschnitten.', ed: 'Cut 100 slices of soap.', xp: 60 },
  legendary: { de: 'Goldader', en: 'Gold vein', dd: 'Etwas Legendäres gezogen.', ed: 'Got something legendary.', xp: 80 },
  fabrik_wash: { de: 'Frisch gewaschen', en: 'Freshly washed', dd: 'Das Gehirn zum ersten Mal gewaschen.', ed: 'Washed the brain for the first time.', xp: 100 },
  all_soft: { de: 'Vollkommen befriedigt', en: 'Fully satisfied', dd: 'Jede sanfte App mindestens einmal geöffnet.', ed: 'Opened every soft app at least once.', xp: 120 },
};

export const achievements = ACH;

export function achName(id) { const a = ACH[id]; return a ? tr(a.de, a.en) : id; }
export function achDesc(id) { const a = ACH[id]; return a ? tr(a.dd, a.ed) : ''; }

export function unlock(id) {
  if (!ACH[id] || state.game.achievements[id]) return false;
  state.game.achievements[id] = Date.now();
  save();
  sfx.fanfare();
  haptic('combo');
  confetti(innerWidth / 2, innerHeight * 0.4, 90);
  bus.emit('toast', { kind: 'ach', title: tr('Achievement freigeschaltet', 'Achievement unlocked'), text: achName(id), sub: achDesc(id), icon: 'trophy' });
  bus.emit('achievement', id);
  if (ACH[id].xp) addXP(ACH[id].xp, null, true);
  addKicks(25, null, true);
  return true;
}

export function addXP(amount, at, quiet = false) {
  const g = state.game;
  g.xp += Math.round(amount);
  if (at) floatText(at.x, at.y, `+${Math.round(amount)} XP`);
  let leveled = false;
  while (g.xp >= xpForLevel(g.level)) {
    g.xp -= xpForLevel(g.level);
    g.level++;
    leveled = true;
  }
  save();
  bus.emit('xp', { amount, quiet });
  if (leveled) {
    sfx.levelUp();
    haptic('levelup');
    confetti(innerWidth / 2, innerHeight / 2, 140);
    const bonus = 20 + g.level * 5;
    g.kicks += bonus;
    bus.emit('toast', { kind: 'level', title: tr(`Level ${g.level}`, `Level ${g.level}`), text: tr(`+${bonus} Kicks. Deine Mutter wäre stolz.`, `+${bonus} Kicks. Your mother would be proud.`), icon: 'star' });
    bus.emit('levelup', g.level);
    if (g.level >= 5) unlock('level_5');
    if (g.level >= 10) unlock('level_10');
  }
}

export function addKicks(amount, at, quiet = false) {
  state.game.kicks += Math.round(amount);
  if (at) floatText(at.x, at.y + 18, `+${Math.round(amount)} K`, '#ff5a1f');
  save();
  bus.emit('kicks', { amount, quiet });
}

export function spendKicks(amount) {
  if (state.game.kicks < amount) return false;
  state.game.kicks -= amount;
  save();
  bus.emit('kicks', { amount: -amount });
  return true;
}

// Global combo: any satisfying action within 1.4s of the last one extends it.
const combo = { n: 0, t: 0, best: 0 };
export function getCombo() { return combo.n; }
export function bumpCombo(at) {
  const now = performance.now();
  combo.n = now - combo.t < 1400 ? combo.n + 1 : 1;
  combo.t = now;
  if (combo.n > combo.best) combo.best = combo.n;
  if (combo.n > 1 && combo.n % 10 === 0) {
    sfx.combo(combo.n / 10);
    haptic('combo');
    addXP(combo.n / 2, at);
    bus.emit('combo', combo.n);
  }
  if (combo.n >= 50) unlock('combo_50');
  bus.emit('combo:tick', combo.n);
  return combo.n;
}

export function stat(key, inc = 1) {
  const s = state.game.stats;
  s[key] = (s[key] || 0) + inc;
  save();
  bus.emit('stat', { key, value: s[key], inc });
  return s[key];
}

export function getStat(key) { return state.game.stats[key] || 0; }

// Shop catalogue. Prices in Kicks.
export const shopItems = [
  { id: 'theme:terminal', kind: 'theme', price: 120, name: { de: 'Theme: Retro-Terminal', en: 'Theme: Retro terminal' } },
  { id: 'theme:paper', kind: 'theme', price: 150, name: { de: 'Theme: Papier-Dark', en: 'Theme: Paper dark' } },
  { id: 'theme:contrast', kind: 'theme', price: 0, name: { de: 'Theme: Hochkontrast', en: 'Theme: High contrast' } },
  { id: 'theme:signal', kind: 'theme', price: 200, name: { de: 'Theme: Signal-Orange', en: 'Theme: Signal orange' } },
  { id: 'fx:crt', kind: 'fx', price: 180, name: { de: 'CRT-Scanlines', en: 'CRT scanlines' } },
  { id: 'cursor:comet', kind: 'cursor', price: 90, name: { de: 'Cursor: Komet', en: 'Cursor: Comet' } },
  { id: 'cursor:blob', kind: 'cursor', price: 110, name: { de: 'Cursor: Glibber', en: 'Cursor: Goo' } },
  { id: 'cursor:cross', kind: 'cursor', price: 60, name: { de: 'Cursor: Fadenkreuz', en: 'Cursor: Crosshair' } },
  { id: 'sound:wood', kind: 'sound', price: 80, name: { de: 'Klicks: Holz', en: 'Clicks: Wood' } },
  { id: 'sound:crystal', kind: 'sound', price: 120, name: { de: 'Klicks: Kristall', en: 'Clicks: Crystal' } },
  { id: 'sound:typewriter', kind: 'sound', price: 100, name: { de: 'Klicks: Schreibmaschine', en: 'Clicks: Typewriter' } },
  { id: 'app:runaway', kind: 'app', price: 250, name: { de: 'App: Der Flüchtling', en: 'App: The Runaway' } },
];

export const owns = (id) => state.game.owned.includes(id);

export function buy(item) {
  if (owns(item.id)) return 'owned';
  if (!spendKicks(item.price)) { sfx.denied(); return 'poor'; }
  state.game.owned.push(item.id);
  save();
  sfx.coin();
  unlock('shopper');
  bus.emit('shop:buy', item);
  return 'ok';
}

// Daily quests and weekly challenges. Seeded by the date, so they stay the same
// all day without a server.
const QUEST_POOL = [
  { id: 'pop', stat: 'pop', n: 150, de: 'Platz 150 Blasen', en: 'Pop 150 bubbles' },
  { id: 'domino', stat: 'domino_fall', n: 60, de: 'Lass 60 Dominos fallen', en: 'Topple 60 dominoes' },
  { id: 'sand', stat: 'sand', n: 3000, de: 'Verschütte 3000 Körner', en: 'Spill 3000 grains' },
  { id: 'draw', stat: 'draw_strokes', n: 30, de: 'Mal 30 Striche', en: 'Paint 30 strokes' },
  { id: 'rhythm', stat: 'rhythm_perfect', n: 40, de: '40 perfekte Beats', en: '40 perfect beats' },
  { id: 'slice', stat: 'slice', n: 40, de: 'Zerschneide 40 Dinge', en: 'Slice 40 things' },
  { id: 'fidget', stat: 'fidget', n: 200, de: '200 mal rumfummeln', en: 'Fiddle 200 times' },
  { id: 'synth', stat: 'synth_notes', n: 120, de: 'Spiel 120 Töne', en: 'Play 120 notes' },
  { id: 'zen', stat: 'zen_drops', n: 50, de: '50 Tropfen in den Teich', en: '50 drops into the pond' },
  { id: 'windows', stat: 'windows_closed', n: 15, de: 'Schließ 15 Fenster', en: 'Close 15 windows' },
  { id: 'whack', stat: 'whack', n: 60, de: 'Zerquetsch 60 Blobs', en: 'Squash 60 blobs' },
  { id: 'chain', stat: 'chain_pops', n: 120, de: '120 Bälle in Kettenreaktionen', en: '120 balls in chain reactions' },
  { id: 'soap', stat: 'soap_slices', n: 30, de: 'Schneid 30 Scheiben Seife', en: 'Cut 30 slices of soap' },
  { id: 'fabrik', stat: 'fabrik_taps', n: 400, de: 'Tipp 400 mal aufs Gehirn', en: 'Tap the brain 400 times' },
  { id: 'overload', stat: 'overload_clicks', n: 300, de: '300 Klicks im Overload', en: '300 clicks in Overload' },
];

function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
const dayKey = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const weekKey = (d = new Date()) => {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return `${t.getUTCFullYear()}-W${Math.ceil(((t - y) / 864e5 + 1) / 7)}`;
};

export function ensureQuests() {
  const g = state.game;
  const dk = dayKey();
  if (g.quests.day !== dk) {
    const r = seeded(dk.split('-').reduce((a, b) => a * 31 + Number(b), 7));
    const pool = [...QUEST_POOL].sort(() => r() - 0.5).slice(0, 3);
    g.quests = { day: dk, list: pool.map((q) => ({ id: q.id, stat: q.stat, n: q.n, start: g.stats[q.stat] || 0, done: false })) };
  }
  const wk = weekKey();
  if (g.weekly.week !== wk) {
    g.weekly = {
      week: wk,
      list: [
        { id: 'w_meltdown', stat: 'meltdowns', n: 1, start: g.stats.meltdowns || 0, done: false, de: 'Einen Meltdown auslösen', en: 'Trigger a meltdown' },
        { id: 'w_combo', stat: 'combo_tens', n: 30, start: g.stats.combo_tens || 0, done: false, de: '30 mal eine 10er-Combo', en: 'Hit a 10 combo 30 times' },
        { id: 'w_apps', stat: 'apps_opened', n: 40, start: g.stats.apps_opened || 0, done: false, de: '40 Apps öffnen', en: 'Open 40 apps' },
      ],
    };
  }
  save();
}

export function questLabel(q) {
  const base = QUEST_POOL.find((p) => p.id === q.id);
  return base ? tr(base.de, base.en) : tr(q.de, q.en);
}

export function questProgress(q) {
  return Math.min(q.n, (state.game.stats[q.stat] || 0) - q.start);
}

function checkQuests() {
  const g = state.game;
  const all = [...g.quests.list.map((q) => [q, 60, 40]), ...g.weekly.list.map((q) => [q, 250, 150])];
  for (const [q, xp, kicks] of all) {
    if (!q.done && questProgress(q) >= q.n) {
      q.done = true;
      save();
      sfx.coin();
      bus.emit('toast', { kind: 'quest', title: tr('Quest erledigt', 'Quest complete'), text: questLabel(q), sub: `+${xp} XP · +${kicks} Kicks`, icon: 'quest' });
      addXP(xp, null, true);
      addKicks(kicks, null, true);
    }
  }
  if (g.quests.list.length && g.quests.list.every((q) => q.done)) unlock('quest_all');
}

bus.on('stat', () => checkQuests());
bus.on('combo', () => stat('combo_tens'));

export function updateStreak() {
  const g = state.game;
  const today = dayKey();
  if (g.lastVisit === today) return;
  const y = new Date(); y.setDate(y.getDate() - 1);
  g.streakDays = g.lastVisit === dayKey(y) ? g.streakDays + 1 : 1;
  g.lastVisit = today;
  save();
  if (g.streakDays >= 3) unlock('streak_3');
  const h = new Date().getHours();
  if (h >= 2 && h < 5) setTimeout(() => unlock('night_owl'), 4000);
}

// Local leaderboard: top 8 per game.
export function submitScore(game, score) {
  const list = state.game.scores[game] || [];
  list.push({ s: Math.round(score), d: Date.now() });
  list.sort((a, b) => b.s - a.s);
  state.game.scores[game] = list.slice(0, 8);
  save();
  const rank = state.game.scores[game].findIndex((e) => e.s === Math.round(score)) + 1;
  if (rank === 1 && list.length > 1) bus.emit('toast', { kind: 'quest', title: tr('Neuer Rekord', 'New record'), text: `${pick({ de: 'Punkte', en: 'Score' })}: ${Math.round(score)}`, icon: 'trophy' });
  return rank;
}
