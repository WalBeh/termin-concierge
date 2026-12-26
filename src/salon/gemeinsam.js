// Zeitlogik, Texte und Vorlagen, die sich Server und Oberfläche teilen. Die Dateien legen sich global ab, hier bekommen sie Namen zum Importieren.
import '../../gemeinsam/logic.js';
import '../../gemeinsam/sprache.js';
import '../../gemeinsam/branchen.js';
import '../../gemeinsam/farbe.js';
import '../../gemeinsam/nachrichten.js';
import '../../gemeinsam/suche.js';
import '../../gemeinsam/kunden.js';

export const T = globalThis.Termin,
  N = globalThis.Nachricht,
  S = globalThis.Sprache,
  B = globalThis.Branchen,
  F = globalThis.Farbe,
  Suche = globalThis.Suche,
  Kunden = globalThis.Kunden;
