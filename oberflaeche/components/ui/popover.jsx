import { Popover as P } from 'radix-ui';
import { cn } from '@/lib/utils';
export const Popover = P.Root,
  PopoverTrigger = P.Trigger,
  PopoverClose = P.Close;
export const PopoverContent = ({ className, ...p }) => (
  <P.Portal>
    <P.Content
      data-slot="popover-content"
      sideOffset={6}
      align="end"
      collisionPadding={12}
      className={cn(
        'z-50 rounded-lg border bg-popover p-3 text-popover-foreground shadow-md outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0',
        className,
      )}
      {...p}
    />
  </P.Portal>
);
