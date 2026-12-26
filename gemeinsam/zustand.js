// Die Zustände eines Termins und ihre Gruppen, für Server und Oberfläche. Kommt ein Zustand dazu, hier bei jeder Gruppe entscheiden, ob er dazugehört.
//   hold    ein Kunde bucht gerade, die Zeit ist kurz reserviert
//   verify  der Kunde muss die Buchung noch über seinen Link bestätigen
//   pay     der Kunde bezahlt gerade die Anzahlung
//   req     Anfrage, der Betrieb muss noch zusagen
//   ok      der Termin steht
//   vor     der Betrieb hat abgesagt und eine neue Zeit vorgeschlagen, d und s sind schon die neue
//   done    abgehakt, der Kunde war da
//   no      nicht gekommen
//   off     abgesagt oder verfallen
export const IM_KALENDER = ['ok', 'req', 'vor']; // liegt beim Betrieb und kommt noch
export const KOMMEND = [...IM_KALENDER, 'verify', 'pay']; // alles, was ein Kunde gebucht hat und noch absagen kann
export const BELEGT = [...KOMMEND, 'done', 'hold']; // braucht Platz im Kalender
export const FEST = ['ok', 'done']; // der Termin gilt oder hat stattgefunden
export const VEREINBART = ['ok', 'vor']; // der Betrieb hat zugesagt, für die alte oder eine neue Zeit
export const MIT_FRIST = ['hold', 'verify', 'pay', 'req', 'vor']; // until sagt, wann der Zustand endet
export const VERFAELLT = ['hold', 'verify']; // verschwindet nach der Frist ohne Nachricht
