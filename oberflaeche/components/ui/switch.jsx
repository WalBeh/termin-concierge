import { Switch as S } from 'radix-ui';
import { cn } from '@/lib/utils';
export const Switch = ({ className, ...p }) => (
  <S.Root
    data-slot="switch"
    className={cn(
      'peer inline-flex h-7 w-12 shrink-0 items-center rounded-full border border-transparent bg-input shadow-xs transition-all outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50 data-[state=checked]:bg-primary',
      className,
    )}
    {...p}
  >
    <S.Thumb className="pointer-events-none block size-6 rounded-full bg-background transition-transform data-[state=checked]:translate-x-5 data-[state=unchecked]:translate-x-0 dark:data-[state=unchecked]:bg-foreground" />
  </S.Root>
);
