// Merkt sich, wo gerade etwas geändert, aber noch nicht gespeichert ist. Beim Verlassen fragt die App dann nach.
import { createContext, useContext, useEffect, useId, useState } from 'react';
const alle = new Set();
export const offen = {
  get ja() {
    return alle.size > 0;
  },
  verwerfen: () => alle.clear(),
};
// Ein geöffnetes Blatt hat eine eigene Liste, damit es beim Schließen nur nach seinen Angaben fragt
export const Bereich = createContext(null);
// werte: die Eingaben eines Formulars. Zurück kommt eine Funktion, die nach dem Speichern aufgerufen wird.
export function useOffen(werte, an = true) {
  const id = useId(),
    bereich = useContext(Bereich),
    text = JSON.stringify(werte),
    [alt, setAlt] = useState(text),
    ja = an && text !== alt;
  useEffect(() => {
    if (!ja) return;
    const l = [alle, bereich].filter(Boolean);
    l.forEach(m => m.add(id));
    return () => l.forEach(m => m.delete(id));
  }, [ja]);
  return () => setAlt(text);
}
