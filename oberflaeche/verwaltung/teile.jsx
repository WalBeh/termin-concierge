import { CircleQuestionMark } from 'lucide-react';
import { Button } from '@/components/ui/button';
export const Speichern = ({ text = 'Speichern', ...p }) => (
  <Button type="submit" className="justify-self-start" {...p}>
    {text}
  </Button>
);
export const Form = ({ onSubmit, ...p }) => (
  <form
    className="grid grid-cols-1 gap-5"
    noValidate
    onSubmit={e => {
      e.preventDefault();
      e.stopPropagation();
      onSubmit();
    }}
    {...p}
  />
);
export const Link = p => <a className="text" target="_blank" rel="noopener" {...p} />;
// Führt zum passenden Abschnitt der Hilfe, in einem eigenen Tab, damit hier nichts Eingetipptes verloren geht. Ohne noopener, sonst kann „Zurück zur Verwaltung“ den Tab dort nicht schließen.
export const Hilfe = ({ zu, children }) => {
  const [seite, anker] = zu.split('#');
  return (
    <a
      className="flex min-h-11 items-center gap-2 justify-self-start font-medium text-primary underline underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
      href={`/docs/${seite}/?von=verwaltung#${anker}`}
      target="hilfe"
    >
      <CircleQuestionMark className="size-5 shrink-0" />
      {children}
    </a>
  );
};
