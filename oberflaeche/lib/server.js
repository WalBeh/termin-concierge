// Verbindung zum Server: Anfragen, Live-Stand und Serverzeit.
import { useCallback, useEffect, useRef, useState } from 'react';
export class ServerFehler extends Error {
  constructor(j, status) {
    super(j.error || 'Fehler');
    Object.assign(this, { status, daten: j });
  }
}
export async function api(path, body) {
  let r;
  const text = body && JSON.stringify(body);
  try {
    // keepalive erlaubt Browsern höchstens 64 KB, Bilder gehen deshalb ohne
    r = await fetch(
      '/api' + path,
      body
        ? {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: text,
            keepalive: text.length < 20000,
          }
        : { cache: 'no-store' },
    );
  } catch {
    throw new ServerFehler({ error: 'Keine Verbindung. Bitte prüf dein Internet und versuch es noch einmal.' }, 0);
  }
  const j = await r.json().catch(() => ({ error: 'Da ist etwas schiefgegangen. Bitte versuch es noch einmal.' }));
  if (!r.ok) throw new ServerFehler(j, r.status);
  return j;
}
let abstand = 0; // Unterschied zwischen Server- und Geräteuhr
export const uhr = ts => {
  if (ts) abstand = ts - Date.now();
};
export const jetzt = () => Date.now() + abstand;
export const useTakt = (ms = 20000) => {
  const [, f] = useState(0);
  useEffect(() => {
    const t = setInterval(() => f(n => n + 1), ms);
    return () => clearInterval(t);
  }, [ms]);
};

// Hält eine Live-Leitung offen. Reißt sie ab, wird mit wachsendem Abstand neu verbunden und zusätzlich nachgefragt.
export function useLeitung(path, onMessage, an = true) {
  const cb = useRef(onMessage);
  cb.current = onMessage;
  useEffect(() => {
    if (!an) return;
    let ws,
      zu = false,
      n = 0,
      t,
      ping,
      offen = false;
    const verbinde = () => {
      ws = new WebSocket(location.origin.replace(/^http/, 'ws') + path);
      ws.onopen = () => {
        offen = true;
        n = 0;
        cb.current(null);
        ping = setInterval(() => {
          if (ws.readyState === 1) ws.send('ping');
        }, 45000);
      };
      ws.onmessage = e => {
        if (e.data !== 'pong') cb.current(JSON.parse(e.data));
      };
      ws.onclose = () => {
        offen = false;
        clearInterval(ping);
        if (!zu) t = setTimeout(verbinde, Math.min(60000, 1500 * 2 ** n++));
      };
    };
    verbinde();
    const poll = setInterval(() => {
      if (!offen && !document.hidden) cb.current(null);
    }, 30000);
    const da = () => {
      if (!document.hidden) cb.current(null);
    };
    document.addEventListener('visibilitychange', da);
    return () => {
      zu = true;
      clearTimeout(t);
      clearInterval(ping);
      clearInterval(poll);
      document.removeEventListener('visibilitychange', da);
      ws?.close();
    };
  }, [path, an]);
}
export function useLaden(path, an = true) {
  const [stand, setStand] = useState(null),
    [fehler, setFehler] = useState(null);
  const laden = useCallback(async () => {
    try {
      const j = await api(path);
      uhr(j.ts);
      setStand(j);
      setFehler(null);
      return j;
    } catch (e) {
      setFehler(e);
    }
  }, [path]);
  useEffect(() => {
    if (an) laden();
  }, [laden, an]);
  return { stand, setStand, fehler, laden };
}
