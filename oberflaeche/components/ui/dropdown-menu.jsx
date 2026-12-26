import { CheckIcon } from 'lucide-react';
import { DropdownMenu as D } from 'radix-ui';
import { cn } from '@/lib/utils';
export const DropdownMenu = D.Root,
  DropdownMenuTrigger = D.Trigger,
  DropdownMenuRadioGroup = D.RadioGroup;
export const DropdownMenuContent = ({ className, ...p }) => (
  <D.Portal>
    <D.Content
      data-slot="dropdown-menu-content"
      sideOffset={6}
      align="end"
      className={cn(
        'z-50 min-w-44 rounded-lg border bg-popover p-1 text-popover-foreground shadow-md data-[state=open]:animate-in data-[state=open]:fade-in-0',
        className,
      )}
      {...p}
    />
  </D.Portal>
);
export const DropdownMenuRadioItem = ({ className, children, ...p }) => (
  <D.RadioItem
    className={cn(
      'relative flex min-h-11 items-center gap-3 rounded-md px-3 pr-9 outline-none select-none focus:bg-accent focus:text-accent-foreground [&_svg]:size-4.5',
      className,
    )}
    {...p}
  >
    {children}
    <D.ItemIndicator className="absolute right-3">
      <CheckIcon />
    </D.ItemIndicator>
  </D.RadioItem>
);
