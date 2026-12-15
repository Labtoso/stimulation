import { tr } from '../core/i18n.js';

export default {
  size: [480, 500],
  mount(ctx) {
    ctx.el.innerHTML = `<article class="pad readme">${tr(`
      <h3>Liesmich.txt</h3>
      <p>Das hier ist ein Betriebssystem, das nichts kann außer sich gut anfühlen. Jeder Klick macht Geräusche, jedes Fenster federt, alles gibt dir XP.</p>
      <p><b>Zwei Seiten.</b> Links die sanften Apps: Blasen platzen lassen, Sand rieseln lassen, malen, Fische gucken. Rechts der rote Knopf. Da drin wird es laut, bunt und dumm. Du entscheidest, wie weit du gehst.</p>
      <p><b>Notausgang.</b> Der rote Panik-Knopf oben rechts stoppt alles sofort. Geht auch mit Esc lange halten, Leertaste lange halten, dreimal auf die obere Leiste tippen oder Handy schütteln.</p>
      <p class="only-phone"><b>Am Handy</b> geht jede App über den ganzen Bildschirm. Zurück kommst du mit dem Pfeil oben links oder indem du vom linken Rand nach rechts wischst. Unten wählst du Feed, OVERLOAD und Trophäen.</p>
      <p class="only-desk"><b>Fenster</b> kann man ziehen, werfen, mit der Ecke unten rechts größer machen und per Doppelklick auf die Titelleiste maximieren. Alt+W schließt, Alt+Tab wechselt.</p>
      <p><b>Fortschritt</b> bleibt in deinem Browser. Kein Konto, kein Server.</p>
      <p><b>Ton</b> startet leise und wird langsam lauter. Alle Sounds werden live im Browser erzeugt, es gibt keine Audiodateien.</p>
      <p class="muted">Achtung: Der Overload-Bereich enthält schnelle Bewegung, Farbwechsel und laute Geräusche.</p>
    `, `
      <h3>Readme.txt</h3>
      <p>This is an operating system that can do nothing except feel good. Every click makes a sound, every window bounces, everything gives you XP.</p>
      <p><b>Two sides.</b> On one side the soft apps: pop bubbles, pour sand, paint, watch fish. On the other, the red button. In there it gets loud, colorful and stupid. You decide how far you go.</p>
      <p><b>Emergency exit.</b> The red panic button top right stops everything instantly. Also works by holding Esc, holding Space, triple-tapping the top bar or shaking your phone.</p>
      <p class="only-phone"><b>On a phone</b> every app takes the whole screen. Go back with the arrow top left or swipe in from the left edge. The bar at the bottom has the feed, OVERLOAD and trophies.</p>
      <p class="only-desk"><b>Windows</b> can be dragged, thrown, resized from the bottom right corner and maximized by double-clicking the title bar. Alt+W closes, Alt+Tab switches.</p>
      <p><b>Progress</b> stays in your browser. No account, no server.</p>
      <p><b>Sound</b> starts quiet and fades up. Every sound is generated live in the browser, there are no audio files.</p>
      <p class="muted">Warning: the Overload area contains fast motion, color changes and loud sounds.</p>
    `)}<p class="legal-links"><a href="https://labtoso.de/impressum/" target="_blank" rel="noopener">${tr('Impressum', 'Imprint')}</a><a href="https://labtoso.de/datenschutz/" target="_blank" rel="noopener">${tr('Datenschutz', 'Privacy')}</a></p></article>`;
  },
};
