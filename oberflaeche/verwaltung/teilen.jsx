// Link zur Kundenseite, QR-Code zum Ausdrucken und Probebuchung. Steht am Ende der Einrichtung und unter „Online-Buchung“.
import { Copy, Download, FlaskConical } from 'lucide-react';
import { useMemo } from 'react';
import { encode } from 'uqr';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/sonner';
import { useApp } from './kern.js';

export function KopierLink({ link }) {
  const kopiere = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast.success('Link kopiert.');
    } catch {
      toast.error('Kopieren geht hier nicht. Markier den Link und kopier ihn selbst.');
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <code className="min-w-0 flex-1 rounded-md border bg-muted px-3 py-2 text-sm break-all select-all">{link}</code>
      <Button variant="outline" onClick={kopiere}>
        <Copy />
        Kopieren
      </Button>
    </div>
  );
}
// Immer schwarz auf weiß mit hellem Rand, sonst lesen ihn manche Kameras nicht
function speichern({ data, size }) {
  const k = Math.ceil(1200 / size),
    l = Object.assign(document.createElement('canvas'), { width: size * k, height: size * k }),
    x = l.getContext('2d');
  x.fillStyle = '#fff';
  x.fillRect(0, 0, l.width, l.height);
  x.fillStyle = '#000';
  data.forEach((z, j) => z.forEach((an, i) => an && x.fillRect(i * k, j * k, k, k)));
  const a = Object.assign(document.createElement('a'), {
    href: l.toDataURL('image/png'),
    download: 'termin-qr-code.png',
  });
  document.body.append(a);
  a.click();
  a.remove();
}
export function Teilen() {
  const { cfg } = useApp(),
    link = cfg.base || location.origin,
    qr = useMemo(() => encode(link, { ecc: 'M', border: 4 }), [link]);
  return (
    <div data-slot="teilen" className="grid gap-5">
      <div className="grid gap-2">
        <b className="font-medium">Dein Link für Kunden</b>
        <p className="text-sm text-muted-foreground">Für deine Website, Instagram oder eine Nachricht.</p>
        <KopierLink link={link} />
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <svg
          viewBox={`0 0 ${qr.size} ${qr.size}`}
          role="img"
          aria-label="QR-Code zu deiner Kundenseite"
          shapeRendering="crispEdges"
          className="size-28 shrink-0 rounded-lg border"
        >
          <rect width="100%" height="100%" fill="#fff" />
          <path
            fill="#000"
            d={qr.data.flatMap((z, j) => z.map((an, i) => (an ? `M${i} ${j}h1v1h-1z` : ''))).join('')}
          />
        </svg>
        <div className="grid min-w-0 flex-1 basis-44 justify-items-start gap-2">
          <p className="text-sm text-muted-foreground">Zum Ausdrucken, für die Theke oder das Schaufenster.</p>
          <Button variant="outline" onClick={() => speichern(qr)}>
            <Download />
            QR-Code speichern
          </Button>
        </div>
      </div>
      <div className="grid justify-items-start gap-2 border-t pt-5">
        <b className="font-medium">Probebuchung</b>
        <p className="text-sm text-muted-foreground">
          Buch einmal wie ein Kunde. Es entsteht kein Termin, und niemand bekommt eine Nachricht. Das geht auch, solange
          die Online-Buchung aus ist.
        </p>
        <Button variant="outline" asChild>
          <a href="/#probe" target="_blank" rel="noopener">
            <FlaskConical />
            Probebuchung starten
          </a>
        </Button>
      </div>
    </div>
  );
}
