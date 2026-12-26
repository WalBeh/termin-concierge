import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Feld } from '@/components/feld';
import { ThemaKnopf } from '@/components/thema';
import { api } from '@/lib/server';
export function Anmelden({ code, fresh, onDrin }) {
  const [pw, setPw] = useState(''),
    [pw2, setPw2] = useState(''),
    [fehler, setFehler] = useState(''),
    [l, setL] = useState(false);
  async function los(e) {
    e.preventDefault();
    if (code && pw.length < 10)
      return setFehler('Bitte nimm mindestens 10 Zeichen, zum Beispiel drei Wörter hintereinander.');
    if (code && pw !== pw2) return setFehler('Die beiden Passwörter sind nicht gleich.');
    setL(true);
    try {
      await api(code ? '/start' : '/login', { password: pw, code });
      history.replaceState(null, '', '/admin');
      onDrin();
    } catch (x) {
      setFehler(x.message);
      setL(false);
    }
  }
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center gap-5 px-4 py-8">
      <div className="flex items-center justify-between">
        <b className="text-lg">Terminverwaltung</b>
        <ThemaKnopf />
      </div>
      <Card>
        {!code && fresh ? (
          <>
            <CardTitle className="text-2xl">Fast fertig</CardTitle>
            <CardDescription>
              Öffne den Einrichtungslink, den dir Claude Code am Ende der Installation gezeigt hat. Dort legst du dein
              Passwort fest.
            </CardDescription>
          </>
        ) : (
          <form onSubmit={los} className="grid gap-4">
            <div className="grid gap-1">
              <CardTitle className="text-2xl">{code ? 'Willkommen!' : 'Anmelden'}</CardTitle>
              {code && (
                <CardDescription>Leg zuerst dein Passwort fest. Damit kommst nur du an deine Termine.</CardDescription>
              )}
            </div>
            <input type="text" name="username" autoComplete="username" value="verwaltung" readOnly hidden />
            <Feld
              label={code ? 'Neues Passwort' : 'Passwort'}
              type="password"
              autoFocus
              autoComplete={code ? 'new-password' : 'current-password'}
              hint={code && 'Mindestens 10 Zeichen'}
              value={pw}
              onChange={v => {
                setPw(v);
                setFehler('');
              }}
              fehler={fehler}
            />
            {code && (
              <Feld label="Noch einmal" type="password" autoComplete="new-password" value={pw2} onChange={setPw2} />
            )}
            <Button type="submit" size="lg" disabled={l || !pw}>
              {code ? 'Passwort speichern' : 'Anmelden'}
            </Button>
            {!code && (
              <p className="text-sm text-muted-foreground">
                Passwort vergessen? Bitte Claude Code im Ordner der App um einen neuen Einrichtungslink. Deine Termine
                bleiben erhalten.
              </p>
            )}
          </form>
        )}
      </Card>
    </main>
  );
}
