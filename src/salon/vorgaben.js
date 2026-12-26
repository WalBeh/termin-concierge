// Feste Grenzen, Fristen und die Einstellungen, mit denen eine neue Installation beginnt.
import { B, F, T } from './gemeinsam.js';
import { DAY, MIN } from './hilfen.js';

export const HOLD = 10 * MIN,
  VERIFY = 30 * MIN,
  KEEP_DAYS = 30,
  KEEP_PAID_DAYS = 180,
  SESSION = 90 * DAY;
export const MAX_OPEN = 2,
  MAX_REQ = 20,
  /* mehr, als ein Anschluss am Tag buchen darf */ MAX_VERIFY = 10,
  MAX_HOLDS = 15,
  MAX_SOCKETS = 300;
export const START = {
  ...T.DEFAULTS,
  v: 2,
  branche: '',
  services: B.BRANCHEN.find(b => b.id === 'leer').services,
  felder: [],
  produkte: { an: false, liste: [] },
  prof: { max: 0 },
  profile: T.PROFILE,
  std: 'offen',
  tage: {},
  web: false,
  setup: 0,
  salon: {
    name: 'Mein Betrieb',
    slogan: '',
    ueber: '',
    taetigkeit: '',
    kammer: '',
    owner: '',
    street: '',
    city: '',
    phone: '',
    whatsapp: '',
    email: '',
    uid: '',
  },
  look: { design: 'shadcn', farbe: F.STANDARD, icon: 'calendar-days', logo: 0, titel: 0, titelPos: 50, portrait: 0 },
  sprachen: { std: 'de', an: ['de'] },
  mail: { from: '', ok: false, aus: false },
  dep: { on: false, amount: 20 },
  wa: { on: false, phoneId: '', wabaId: '' },
  bot: { site: '' },
  base: '',
  concierge: { an: false, phone: '', adr: true, weg: 'wa' },
  sperrliste: [],
  anfrageFrist: 48,
  adrSpaet: false,
  aboNeutral: false,
  uebersetzen: true,
};
// Einstellungen aus Version 1 (nur Friseur, Deutsch und Türkisch, eine Dauer für alles) in die heutige Form bringen
export const ICONS = Object.fromEntries(B.BRANCHEN[0].services.map(s => [s.id, s.icon]));
export const ausV1 = ({ dur = 60, ...c }) => ({
  ...c,
  v: 2,
  branche: 'friseur',
  slot: dur,
  setup: c.setup >= 5 ? 9 : c.setup ? c.setup + 1 : 0,
  look: { design: 'shadcn', farbe: '#2546c7', icon: 'scissors', logo: 0 },
  sprachen: { std: 'de', an: ['de', 'tr'] },
  salon: { name: 'Friseur', taetigkeit: B.BRANCHEN[0].taetigkeit, kammer: B.BRANCHEN[0].kammer, ...c.salon },
  wa: { ...c.wa, on: false }, // die Vorlagen heißen jetzt anders
  services: (c.services?.length ? c.services : B.BRANCHEN[0].services).map(s => ({
    puf: 0,
    ab: false,
    ort: 'hier',
    info: '',
    icon: ICONS[s.id] || 'scissors',
    ...s,
    dur: null,
  })),
});
export const SECRETS = ['resend', 'stripe', 'stripeHook', 'wa', 'bot', 'resendHook'];
export const HOOK = /^whsec_[A-Za-z0-9+/]{16,}=*$/; // Schlüssel, mit dem Resend seine Meldungen unterschreibt
export const MEINE = 5; // so viele kommende Termine merkt sich ein Browser
export const CFG_ZU = ['sperrliste', 'concierge']; // Einstellungen, die verschlüsselt gespeichert werden
export const BEISEITE_TAGE = 180; // so lange bleiben Daten eines verlorenen Schlüssels höchstens liegen
export const KI_AM_TAG = 150,
  KI_ZUGLEICH = 3,
  KI_VERSUCHE = 3; // Übersetzungen am Tag (je zwei Anfragen), Sprachen gleichzeitig, und wie oft ein Text versucht wird, bevor das Original stehen bleibt
export const NACHFRIST = 14; // so viele Tage nach dem passenden Tag verfällt eine Erinnerung, die nicht verschickt werden konnte
// Am Telefon geklärt heißt: Der Kunde kennt Termin, Zeit und Dauer. Dann erledigen sich alle drei Nachrichten auf einmal.
export const GEKLAERT = ['steht', 'verschoben', 'laenger'];
export const WA_KINDS = [
    'bestaetigen',
    'steht',
    'erinnerung',
    'verschoben',
    'laenger',
    'vorschlag',
    'absage',
    'abgesagt',
  ],
  WA_EXTRA = ['laenger', 'vorschlag', 'absage']; // fehlt nur für diese die Freigabe, läuft alles andere weiter

export const HALT = {
  neu: 'Für die Kundendaten gibt es noch keinen Schlüssel.',
  fehlt: 'Der Schlüssel für die Kundendaten fehlt.',
  ungueltig: 'Der Schlüssel für die Kundendaten ist nicht vollständig.',
  falsch: 'Der Schlüssel für die Kundendaten passt nicht.',
  umstellung: 'Die Kundendaten ließen sich nicht verschlüsseln.',
};

export const FELDER = /\{(name|wann|leistung|alt|bis|dauer|bisher|ende)\}/g; // was in einer WhatsApp-Vorlage stehen kann
