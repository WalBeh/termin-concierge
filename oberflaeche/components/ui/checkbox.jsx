import { CheckIcon } from 'lucide-react';
import { Checkbox as C } from 'radix-ui';
import { cn } from '@/lib/utils';
export const Checkbox = ({ className, ...p }) => (
  <C.Root
    data-slot="checkbox"
    className={cn(
      'peer size-5.5 shrink-0 rounded-[5px] border border-input bg-background shadow-xs dark:bg-input/30 transition-shadow outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50 aria-invalid:border-destructive data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground dark:border-foreground/50 dark:aria-invalid:border-destructive dark:data-[state=checked]:border-primary dark:data-[state=checked]:bg-primary',
      className,
    )}
    {...p}
  >
    <C.Indicator className="grid place-content-center">
      <CheckIcon className="size-4.5" strokeWidth={3} />
    </C.Indicator>
  </C.Root>
);
