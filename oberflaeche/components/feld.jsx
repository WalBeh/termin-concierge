import { useId } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Auswahl } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
// Beschriftung, Hinweis, Eingabe und Fehler gehören zusammen (shadcn Field)
export function Feld({ label, hint, fehler, className, onChange, lang: mehrzeilig, liste, zusatz, ...p }) {
  const id = useId(),
    mehr = {
      id,
      'aria-invalid': !!fehler || undefined,
      'aria-describedby': [hint && id + 'h', fehler && id + 'f'].filter(Boolean).join(' ') || undefined,
    },
    E = mehrzeilig ? Textarea : Input;
  return (
    <div data-slot="field" className={'grid min-w-0 content-start gap-1.5 ' + (className || '')}>
      <Label htmlFor={id}>
        {label}
        {zusatz && <span className="font-normal text-muted-foreground"> ({zusatz})</span>}
      </Label>
      {hint && (
        <p id={id + 'h'} className="text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      {liste ? (
        <Auswahl {...mehr} className="w-full min-w-0 [&>span]:truncate" list={liste} onChange={onChange} {...p} />
      ) : (
        <E {...mehr} onChange={e => onChange(e.target.value)} {...p} />
      )}
      {fehler && (
        <p id={id + 'f'} role="alert" className="text-sm font-medium text-destructive">
          {fehler}
        </p>
      )}
    </div>
  );
}
export function Haken({ children, checked, onChange, fehler, ...p }) {
  const id = useId();
  return (
    <div data-slot="field" className="flex items-start gap-3">
      <Checkbox
        id={id}
        checked={checked}
        onCheckedChange={v => onChange(v === true)}
        aria-invalid={fehler || undefined}
        {...p}
      />
      <label htmlFor={id} className="leading-snug">
        {children}
      </label>
    </div>
  );
}
export function Schalter({ children, hint, ...p }) {
  const id = useId();
  return (
    <div data-slot="field" className="flex items-center justify-between gap-4">
      <label htmlFor={id} className="grid font-medium">
        {children}
        {hint && <span className="text-sm font-normal text-muted-foreground">{hint}</span>}
      </label>
      <Switch id={id} {...p} />
    </div>
  );
}
