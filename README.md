# Stimulation OS

Ein Betriebssystem im Browser, das nichts kann außer sich gut anfühlen. Jeder Klick macht ein Geräusch, Fenster federn beim Ziehen, und für fast alles gibt es XP.

Läuft hier: https://stimulation.labtoso.de

## Was drin ist

Erst die ruhigen Sachen:

- Pop Lab: Luftpolsterfolie, die nie alle wird
- Sandkasten: Fallsand mit Wasser, Lava und Pflanzen
- Glow Draw: Leuchtstift mit 2- bis 12-facher Spiegelung
- Slicer, Rhythm Tap, Domino Dreams, Fidget Box, Zen-Teich
- Synth-Pad mit Looper
- Video Stimulation: Seife schneiden, Schleim, Knete, Sand, Hydraulikpresse und Runner-Gameplay, mehrere Clips gleichzeitig, dazu Untertitel Wort für Wort. Die Videos laufen über den YouTube-Player, aber erst wenn man zustimmt. Wer das nicht will, bekommt selbst gezeichnete Clips.

Dann OVERLOAD. Ein roter Knopf, zehn Stufen, ein Chaos-Knopf und ein Pegel, der bei 100 % alles schmelzen lässt. Danach startet das System neu und du bekommst die Trophäe „Gehirn gegrillt“.

Drumherum gibt es Level, die Währung Kicks, einen Shop mit Themes, Tagesquests, Wochenaufgaben, einen kaputten Taschenrechner, einen Papierkorb mit eigenem Willen und ein Maskottchen, das alles kommentiert.

Am Handy sieht es anders aus als am Rechner: Startbildschirm mit Kacheln, Leiste unten, Apps im Vollbild. Zurück geht mit dem Pfeil oder einem Wisch vom linken Rand.

## Sicherheit

OVERLOAD enthält schnelle Bewegung, starke Farbwechsel und laute Töne. Vorher kommt eine Warnung, und „Strobe-frei“ ist standardmäßig an. Großflächige Blitze sind auf höchstens drei pro Sekunde begrenzt (WCAG 2.3.1). Bei `prefers-reduced-motion` läuft eine ruhigere Fassung.

Raus kommst du immer:

- roter Panik-Knopf oben rechts
- Esc oder Leertaste lange halten
- Handy schütteln oder dreimal auf die obere Leiste tippen

## Lokal starten

Es gibt keinen Build-Schritt. Irgendeinen statischen Server im Ordner starten, zum Beispiel:

```sh
python3 -m http.server 8000
```

Dann `http://localhost:8000` öffnen. Mit `?quick` wird der Bootscreen übersprungen, mit `?app=poplab` öffnet direkt eine App.

Der Code ist reines JavaScript mit ES-Modulen: `core/` (Fenster, Spielstand, Apps), `audio/`, `fx/`, `ui/`, `apps/`, `assets/`. Der Spielstand liegt nur im `localStorage` des Browsers.

## Videos

Die Liste steht in `apps/videos.js`, nach Kategorie sortiert. Das sind nur YouTube-IDs, also einfach austauschen. Videos, deren Einbettung gesperrt ist, werden beim Abspielen übersprungen und gemerkt. Abgespielt wird über `youtube-nocookie.com`, stumm, der Originalton lässt sich per Knopf einschalten. Die Videos gehören ihren Urhebern, hier wird nichts kopiert oder selbst gehostet.

## Sounds und Lizenzen

Es gibt keine Audiodateien. Jeder Ton wird beim Abspielen mit der Web Audio API erzeugt, aus Oszillatoren, FM-Glocken, gefiltertem Rauschen und einem Raumhall, der ebenfalls im Browser berechnet wird. Nichts davon ist aufgenommen.

Schriften:

- Bricolage Grotesque, SIL Open Font License 1.1 (`assets/fonts/OFL-Bricolage.txt`)
- JetBrains Mono, SIL Open Font License 1.1 (`assets/fonts/OFL-JetBrainsMono.txt`)

Icons und das Maskottchen sind selbst gezeichnet.

## Rechtliches

- [Impressum](https://labtoso.de/impressum/)
- [Datenschutz](https://labtoso.de/datenschutz/)
