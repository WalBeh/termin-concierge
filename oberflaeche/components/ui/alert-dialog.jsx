import { AlertDialog as A } from 'radix-ui';
import { cn } from '@/lib/utils';
import { buttonVariants } from './button';
// Kurzform für eine Rückfrage: <Rueckfrage titel text ja onJa>Knopf</Rueckfrage>
export const Rueckfrage = ({ titel, text, ja, nein = 'Abbrechen', variant = 'destructive', onJa, children }) => (
  <A.Root><A.Trigger asChild>{children}</A.Trigger><A.Portal>
    <A.Overlay className="fixed inset-0 z-50 bg-black/50 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
    <A.Content data-slot="alert-dialog-content" className="fixed top-1/2 left-1/2 z-50 grid w-[min(28rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 gap-4 rounded-xl border bg-background p-6 shadow-lg outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95">
      <div className="grid gap-2"><A.Title className="font-display text-xl font-bold">{titel}</A.Title><A.Description className="text-muted-foreground">{text}</A.Description></div>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><A.Cancel className={buttonVariants({ variant: 'outline' })}>{nein}</A.Cancel><A.Action className={cn(buttonVariants({ variant }))} data-variant={variant} onClick={onJa}>{ja}</A.Action></div>
    </A.Content></A.Portal></A.Root>
);
